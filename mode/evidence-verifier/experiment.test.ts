import assert from 'node:assert/strict';
import { DATASETS } from './dataset';
import { analyzeJob } from '../job-analysis';
import { compareCase } from './experiment';
import type { LocalNliModel } from './nli';
import { buildPremise } from './rule';
import type { EvidenceCase, NliScores } from './types';

assert.equal(DATASETS.regression.length, 38);
assert.equal(DATASETS.shared.length, 20);
assert.equal(DATASETS.debug.length, 18);
assert.equal(DATASETS.heldout.length, 24);
for (const dataset of [DATASETS.dev, DATASETS.blind, DATASETS.blind2, DATASETS.blind3, DATASETS.blind4, DATASETS.blind5, DATASETS.blind6, DATASETS.blind7, DATASETS.blind8, DATASETS.blind9, DATASETS.blind10, DATASETS.blind11]) {
  assert.equal(dataset.length, 24);
  for (const direction of ['数据分析', '产品', '视觉设计', '电子信息'] as const) {
    const cases = dataset.filter((entry) => entry.direction === direction);
    assert.equal(cases.length, 6, direction);
    assert.equal(cases.filter((entry) => entry.expected === 'support').length, 3, direction);
    assert.equal(cases.filter((entry) => entry.expected === 'reject').length, 3, direction);
  }
}

const contextCase: EvidenceCase = {
  ...DATASETS.dev[0],
  contextBefore: '前一条经历。',
  contextAfter: '后一条说明。',
};
const premise = buildPremise(contextCase);
assert.ok(premise.includes('前一条经历。'));
assert.ok(premise.includes(contextCase.candidate));
assert.ok(premise.includes('后一条说明。'));

function fakeModel(scores: NliScores, calls: { count: number }): LocalNliModel {
  const label = (Object.entries(scores).sort((left, right) => right[1] - left[1])[0]?.[0] ?? 'neutral') as keyof NliScores;
  return {
    modelLoadMs: 0,
    labelMapping: { '0': 'entailment', '1': 'neutral', '2': 'contradiction' },
    async predict() {
      calls.count += 1;
      return { label, scores, durationMs: 1 };
    },
  };
}

for (const input of ['resume', 'supplement'] as const) {
  for (const testCase of DATASETS.regression) {
    const calls = { count: 0 };
    const result = await compareCase({ ...testCase, input }, fakeModel({ entailment: 0.01, neutral: 0.09, contradiction: 0.9 }, calls), { entailment: 0.55, margin: 0.1 });
    assert.equal(result.ruleFirstCorrect, true, `C规则 ${input} ${testCase.id}`);
    assert.equal(result.ruleFirstModelCorrect, true, `C模型 ${input} ${testCase.id}`);
    const hasAmbiguousCandidate = result.ruleFirst.candidates.some((candidate) => candidate.disposition === 'needs-review' || candidate.disposition === 'pending-by-model');
    if (hasAmbiguousCandidate) {
      assert.equal(result.ruleFirstModel.modelCalls, 1, `仅待核对候选可调用模型 ${input} ${testCase.id}`);
      assert.equal(calls.count, 1, `仅待核对候选可调用模型 ${input} ${testCase.id}`);
    } else {
      assert.equal(result.ruleFirst.modelCalls, 0, `明确候选不应调用模型 ${input} ${testCase.id}`);
      assert.equal(calls.count, 0, `明确候选不应调用模型 ${input} ${testCase.id}`);
    }
  }
}

const expectedTargets: Record<string, string> = {
  'cap:sql:join': 'SQL 联表查询',
  'cap:sql:dedupe': 'SQL 去重',
  'cap:task:requirement-priority': '需求优先级排序',
  'cap:task:prototype-iteration': '根据用户反馈迭代原型',
  'cap:task:mobile-hierarchy': '移动端信息层级设计',
  'cap:task:sensor-debug': '传感器联调与调试',
  'cap:task:metric-system': '搭建业务指标体系',
};
for (const input of ['resume', 'supplement'] as const) {
  for (const testCase of DATASETS.shared) {
    const result = await compareCase({ ...testCase, input }, null, { entailment: 0.55, margin: 0.1 });
    assert.equal(result.ruleFirstCorrect, true, `共享引文 ${input} ${testCase.id}`);
    assert.equal(result.ruleFirst.targetText, expectedTargets[testCase.resultId], `目标识别 ${testCase.id}`);
    assert.match(result.ruleFirst.targetSource ?? '', /^capability:/, `目标来源 ${testCase.id}`);
    if (testCase.expected === 'support') assert.ok(result.ruleFirst.evidenceText.includes(testCase.quote), `引用归属 ${testCase.id}`);
  }
}

const isolationGroups = [
  { jd: '必须掌握 SQL 联表查询与 SQL 去重', target: 'cap:sql:join', other: 'cap:sql:dedupe', text: '使用 SQL 联表查询活动与报名数据' },
  { jd: '负责需求优先级排序，并根据用户反馈迭代原型', target: 'cap:task:requirement-priority', other: 'cap:task:prototype-iteration', text: '完成需求优先级排序，明确先做报名修复' },
  { jd: '负责移动端信息层级设计，并根据用户反馈迭代原型', target: 'cap:task:mobile-hierarchy', other: 'cap:task:prototype-iteration', text: '优化手机端活动页的信息层级' },
  { jd: '负责传感器联调与调试，并搭建业务指标体系', target: 'cap:task:sensor-debug', other: 'cap:task:metric-system', text: '完成传感器调试并恢复通信' },
];
for (const group of isolationGroups) {
  const analysis = analyzeJob({
    job: { id: `isolation-${group.target}`, name: '补充隔离', rawText: group.jd },
    resumeText: '',
    supplements: { [group.target]: { kind: 'text', value: group.text, updatedAt: '2026-11-29T00:00:00Z' } },
  });
  const target = analysis.evaluation.results.find((row) => row.id === group.target)!;
  const other = analysis.evaluation.results.find((row) => row.id === group.other)!;
  assert.equal(target.status, 'meet', group.target);
  assert.notEqual(other.status, 'meet', group.other);
  assert.equal(other.profileValue, '暂无简历证据', group.other);
}

const multiJd = '负责排查支付转化率异常。必须使用 SQL 联表统计活动报名数据。';
const multiBase = {
  split: 'dev' as const,
  direction: '数据分析' as const,
  category: '混合上下文' as const,
  jd: multiJd,
};
const sqlOnly = '实践经历\n用 SQL 联表统计活动报名数据';
const anomalyOnly = '实践经历\n排查支付转化率异常，定位到埋点缺失';
const both = '实践经历\n用 SQL 联表统计活动报名数据\n排查支付转化率异常，定位到埋点缺失';
const sqlCase: EvidenceCase = { ...multiBase, id: 'multi-sql', expected: 'support', resumeText: sqlOnly, resultId: 'cap:sql:join', candidate: '用 SQL 联表统计活动报名数据', hypothesis: '求职者本人使用 SQL 联表统计活动报名数据', quote: '用 SQL 联表统计活动报名数据' };
const anomalyCase: EvidenceCase = { ...multiBase, id: 'multi-anomaly', expected: 'support', resumeText: anomalyOnly, resultId: 'cap:task:metric-anomaly', candidate: '排查支付转化率异常，定位到埋点缺失', hypothesis: '求职者本人排查支付转化率异常', quote: '排查支付转化率异常' };

const sqlOnlyResult = await compareCase(sqlCase, null, { entailment: 0.55, margin: 0.1 });
const anomalyAgainstSql = await compareCase({ ...anomalyCase, expected: 'reject', resumeText: sqlOnly }, null, { entailment: 0.55, margin: 0.1 });
assert.equal(sqlOnlyResult.ruleFirst.supported, true);
assert.equal(anomalyAgainstSql.ruleFirst.supported, false);
assert.equal(sqlOnlyResult.ruleFirst.itemQuote, '必须使用 SQL 联表统计活动报名数据');
assert.equal(anomalyAgainstSql.ruleFirst.itemQuote, '负责排查支付转化率异常');

const anomalyOnlyResult = await compareCase(anomalyCase, null, { entailment: 0.55, margin: 0.1 });
const sqlAgainstAnomaly = await compareCase({ ...sqlCase, expected: 'reject', resumeText: anomalyOnly }, null, { entailment: 0.55, margin: 0.1 });
assert.equal(anomalyOnlyResult.ruleFirst.supported, true);
assert.equal(sqlAgainstAnomaly.ruleFirst.supported, false);

const bothSql = await compareCase({ ...sqlCase, resumeText: both }, null, { entailment: 0.55, margin: 0.1 });
const bothAnomaly = await compareCase({ ...anomalyCase, resumeText: both }, null, { entailment: 0.55, margin: 0.1 });
assert.equal(bothSql.ruleFirst.supported, true);
assert.equal(bothAnomaly.ruleFirst.supported, true);
assert.ok(bothSql.ruleFirst.evidenceText.includes('用 SQL 联表统计活动报名数据'));
assert.ok(bothAnomaly.ruleFirst.evidenceText.includes('排查支付转化率异常'));

const supplemented = analyzeJob({
  job: { id: 'multi-supplement', name: '多要求补充隔离', rawText: multiJd },
  resumeText: '',
  supplements: { 'cap:sql:join': { kind: 'text', value: '用 SQL 联表统计活动报名数据', updatedAt: '2026-11-29T00:00:00Z' } },
});
const supplementedSql = supplemented.evaluation.results.find((row) => row.id === 'cap:sql:join')!;
const supplementedAnomaly = supplemented.evaluation.results.find((row) => row.id === 'cap:task:metric-anomaly')!;
assert.equal(supplementedSql.status, 'meet');
assert.notEqual(supplementedAnomaly.status, 'meet');
assert.equal(supplementedAnomaly.profileValue, '暂无简历证据');

const positive = DATASETS.dev.find((entry) => entry.id === 'dev-electronic-1')!;
const plan = DATASETS.dev.find((entry) => entry.id === 'dev-electronic-2')!;
const participant = DATASETS.dev.find((entry) => entry.id === 'dev-data-3')!;
const multi = DATASETS.dev.find((entry) => entry.id === 'dev-data-1')!;

const blockedCalls = { count: 0 };
const blocked = await compareCase({
  ...positive,
  resumeText: '实践经历\n没有传感器相关经历',
}, fakeModel({ entailment: 0.99, neutral: 0.005, contradiction: 0.005 }, blockedCalls), { entailment: 0.55, margin: 0.1 });
assert.equal(blocked.baseline.supported, false);
assert.equal(blocked.ruleFirst.supported, false);
assert.equal(blocked.ruleFirstModel.supported, false);
assert.equal(blockedCalls.count, 0);

const rejectedCalls = { count: 0 };
const rejected = await compareCase(plan, fakeModel({ entailment: 0.01, neutral: 0.09, contradiction: 0.9 }, rejectedCalls), { entailment: 0.55, margin: 0.1 });
assert.equal(rejected.baseline.supported, true);
assert.equal(rejected.ruleFirst.supported, false);
assert.equal(rejected.ruleFirst.modelCalls, 0);
assert.equal(rejectedCalls.count, 0);

const participantCalls = { count: 0 };
const reviewedParticipant = await compareCase(participant, fakeModel({ entailment: 0.96, neutral: 0.03, contradiction: 0.01 }, participantCalls), { entailment: 0.55, margin: 0.1 });
assert.equal(reviewedParticipant.ruleFirst.supported, false);
assert.equal(reviewedParticipant.ruleFirstModel.supported, true);
assert.equal(reviewedParticipant.ruleFirstModel.modelCalls, 1);
assert.equal(reviewedParticipant.ruleFirstModel.candidates[0]?.claims[0]?.role, 'participant');
assert.equal(participantCalls.count, 1);

const multiResult = await compareCase(multi, fakeModel({ entailment: 0.9, neutral: 0.05, contradiction: 0.05 }, { count: 0 }), { entailment: 0.55, margin: 0.1 });
assert.ok(multiResult.ruleFirst.candidates.length >= 2);
assert.equal(multiResult.ruleFirst.supported, true);
assert.ok(multiResult.ruleFirst.candidates.some((entry) => entry.disposition === 'excluded'));
assert.ok(multiResult.ruleFirst.candidates.some((entry) => entry.disposition === 'retained'));

const withHints = await compareCase({ ...positive, actionHint: '错误动作', objectHint: '错误对象' }, null, { entailment: 0.55, margin: 0.1 });
const withoutHints = await compareCase(positive, null, { entailment: 0.55, margin: 0.1 });
assert.equal(withHints.ruleFirst.supported, withoutHints.ruleFirst.supported);
assert.equal(withHints.ruleFirst.verdict, withoutHints.ruleFirst.verdict);
assert.deepEqual(withHints.ruleFirst.candidates.map(({ claims, disposition, reasons }) => ({ claims, disposition, reasons })), withoutHints.ruleFirst.candidates.map(({ claims, disposition, reasons }) => ({ claims, disposition, reasons })), '测试 hint 不得参与判定');

const supplementPlan = await compareCase({ ...plan, input: 'supplement' }, fakeModel({ entailment: 0.01, neutral: 0.09, contradiction: 0.9 }, { count: 0 }), { entailment: 0.55, margin: 0.1 });
assert.equal(supplementPlan.ruleFirst.supported, false);
assert.equal(supplementPlan.ruleFirst.modelCalls, 0);

console.log('PASS: 三十八条动作范围回归、多要求JD隔离、结构化目标贯穿、限定条件、行为人归属与补充入口');
