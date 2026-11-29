import assert from 'node:assert/strict';
import { alignAction, applyLtp } from './align';
import type { TargetRequirement } from '../evidence-verifier/claim-facts';
import type { RuleFirstDecision } from '../evidence-verifier/types';
import type { LtpParseResult } from './types';

function parsed(text: string, actions: LtpParseResult['actions']): LtpParseResult {
  return { text, tokens: [], raw: { cws: [], pos: [], ner: [], srl: [], dep: { head: [], label: [] } }, actions };
}

const mobileTarget: TargetRequirement = {
  action: /优化|调整|设计|梳理|重排/,
  object: /信息层级|内容层级/,
  requiredObjects: ['信息层级'],
  qualifier: /移动端|手机端|H5/,
  conditions: [{ label: '移动端', pattern: /移动端|手机端|H5/, conflict: /桌面端|PC端/ }],
  actionLabel: '移动端信息层级设计',
  objectLabel: '信息层级',
  qualifierLabel: '移动端',
};

const mobileGood = parsed('优化手机端活动页的信息层级', [{ source: 'srl', predicate: '优化', action: '优化', tokenStart: 0, tokenEnd: 0, start: 0, end: 2, actor: 'unknown', arguments: [{ role: 'A1', text: '手机端活动页的信息层级', start: 2, end: 12 }] }]);
assert.equal(alignAction(mobileTarget, mobileGood).conditions[0]?.status, 'met');

const mobileBad = parsed('优化桌面端信息层级并给手机端配色', [{ source: 'srl', predicate: '优化', action: '优化', tokenStart: 0, tokenEnd: 0, start: 0, end: 2, actor: 'unknown', arguments: [{ role: 'A1', text: '桌面端信息层级', start: 2, end: 9 }] }]);
assert.equal(alignAction(mobileTarget, mobileBad).conditions[0]?.status, 'conflict');

const sensorTarget: TargetRequirement = { action: /调试|联调/, object: /传感器/, actionLabel: '传感器调试', objectLabel: '传感器' };
const handoff = parsed('我把调试传感器的任务交给王工', [{ source: 'srl', predicate: '调试', action: '调试', tokenStart: 2, tokenEnd: 2, start: 2, end: 4, actor: 'other', arguments: [{ role: 'A1', text: '传感器', start: 4, end: 7 }], embeddedInHandoff: true }]);
assert.match(alignAction(sensorTarget, handoff).reason, /他人/);

const baseline: RuleFirstDecision = {
  supported: false,
  verdict: '无有效证据',
  reason: '明确排除',
  evidenceText: '',
  candidates: [{ text: '我把调试传感器的任务交给王工', claims: [], rule: { supported: false, status: 'unknown', verdict: '简历未提及', reason: '', profileValue: '', evidenceText: '' }, disposition: 'excluded', reasons: ['他人完成'], durationMs: 0 }],
  modelCalls: 0,
  durationMs: 0,
};
const decision = applyLtp(baseline, sensorTarget, new Map([['我把调试传感器的任务交给王工', handoff]]));
assert.equal(decision.supported, false);
assert.equal(decision.candidates[0]?.disposition, 'excluded');

console.log('PASS: LTP 语义角色、条件冲突、他人归属与明确排除不可提升');
