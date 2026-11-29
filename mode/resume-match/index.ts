import type { CapabilityRequirement, ExtractedItem, FitEvaluation, FitResult, Job } from '../../src/types';
import {
  formatSupplement,
  validateSupplement,
  type SupplementMap,
} from '../resume-supplement';

import { toolTaskEvidence, toolTaskFor } from './requirements';
import {
  action,
  BUILT_IN_TASK_EVIDENCE_RULES,
  extractResumeFacts,
  knownTask,
  pendingLead,
  positiveParts,
  SQL,
  uncertainActor,
  UNCERTAIN_EVIDENCE_VERDICT,
  UNVERIFIABLE_VERDICT,
  usableMention,
  type CompiledTaskEvidence,
  type ResumeFacts,
  type Source,
  type TaskEvidenceRules,
} from './facts';
export {
  compileTaskEvidence,
  extractResumeFacts,
  UNCERTAIN_EVIDENCE_VERDICT,
  UNVERIFIABLE_VERDICT,
  type ResumeFacts,
  type TaskEvidenceInput,
  type TaskEvidenceRules,
} from './facts';

export interface MatchResumeOptions {
  taskEvidence?: TaskEvidenceRules;
}

type Evidence = { verdict: string; reason: string; line?: Source; status: FitResult['status'] };
const missing = (reason = '简历未体现这项要求，无法确认。'): Evidence => ({ verdict: '简历未提及', reason, status: 'unknown' });
const sourced = (line: Source, verdict: string, reason: string, status: FitResult['status'] = 'meet'): Evidence => ({ line, verdict, reason, status });
const unavailable = (): Evidence => ({
  verdict: UNVERIFIABLE_VERDICT,
  reason: '这项任务还没有配置简历证据规则，暂无法自动核对；可以查看 JD 原句或补充经历。',
  status: 'info',
});
const monitoring = /监控|监测|追踪|跟踪|周报|日报|月报|看板/;

function usesTool(text: string, label: string): boolean {
  const tool = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(/^[a-z\d]/i.test(label) ? `(?<![a-z\\d])${tool}(?![a-z\\d])` : tool, 'i').test(text);
}

const OBJECT_WINDOW = 36;
const COMPLETED_LEAD = /(?:已(?:经)?[^，,但不过然而]{0,14}|(?:成功)?完成(?:了)?|做了)[^，,但不过然而]{0,10}$/;
const PENDING_SCOPE = /计划|打算|想要|希望|未来|后续|下一步|拟(?:于|在|将|进行|开展|学习)?|准备|需要|亟待|待定|尚需|尚待|有待|仍需|预计|预定|明天|后天|下周|本周|下月|下季度|本季度|近期|明年|年底|之后|以后|到货后/;
const CONDITIONAL_SCOPE = /(?:如果|假如|假设|若|要是|倘若|一旦)[^。；;]{0,40}[，,][^。；;]{0,24}$/;
const CONDITIONAL_LEAD = /(?:如果|假如|假设|若|要是|倘若|一旦)[^。；;]{0,40}$/;
const ONLY_CONDITION_SCOPE = /(?:只有|唯有)[^。；;]{0,48}(?:才能|才可以|才可|才|方能)[^。；;]{0,18}$/;
const ONLY_CONDITION_LEAD = /(?:只有|唯有)[^。；;]{0,48}$/;
const WAIT_CONDITION_SCOPE = /(?:等到|待到|等)[^。；;]{0,48}(?:再|后|才能|才|方可)[^。；;]{0,18}$/;
const NEGATIVE_LEAD = /(?:未|没有|没|尚未|不曾|无需|不会)[^，,但然而]{0,14}$/;
const ABILITY_ONLY_LEAD = /(?:熟悉|了解|掌握|精通|擅长|了解过)[^，,但然而]{0,16}$/;
const OTHER_ACTOR_TERMS = '团队|同事|队友|导师|老师|组长|组员|他人|项目组|同组成员|外部|供应商|厂商|外包|第三方|服务商|项目经理|产品经理|负责人|同学|实习生|主管|总监|设计师|工程师|实验室工程师|师兄|师姐|学长|班长|队长|维修师傅|师傅';
const OTHER_ACTOR = new RegExp(OTHER_ACTOR_TERMS);
const ACTOR = new RegExp(`我|本人|自己|${OTHER_ACTOR_TERMS}`, 'g');
const SELF_ACTOR = /我|本人|自己/;
const STRONG_CLAIM_ACTION = /完成|负责|参与|使用|用|排查|定位|调试|联调|标定|校准|接入|连接|监控|监测|追踪|跟踪|分析|统计|清洗|去重|汇总|绘制|计算|撰写|对接|提出|优化|交付|推动|搭建|构建|设计|建立|开发|制作|生成|执行|处理|迭代|调整|改进|修改|收集|查看|复现|验证/;
const FOLLOWING_INCOMPLETE = /(?:尚未|暂未|未(?:能)?(?:开始|启动|完成|开展|执行|实施)|没有(?:开始|启动|完成|开展|执行|实施)|仍在|还在|尚在|下一阶段|下一步|下一项|后续)/;

interface Span { index: number; length: number; text: string }
interface CandidateSegment { source: Source; blocked?: boolean }
type Actor = 'self' | 'other' | 'ambiguous' | 'unspecified';

function matches(text: string, patterns: readonly RegExp[]): Span[] {
  return patterns
    .flatMap((pattern) => {
      const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
      return [...text.matchAll(new RegExp(pattern.source, flags))].map((match) => ({
        index: match.index ?? 0,
        length: match[0].length,
        text: match[0],
      }));
    })
    .sort((left, right) => left.index - right.index);
}

function actionMatches(text: string, actions: readonly RegExp[]): Span[] {
  return matches(text, actions);
}

function roleWordAction(text: string, action: Span): boolean {
  return /^(?:师|经理|负责人|工程师|总监|主管|同学|实习生|师兄|师姐|学长)/.test(text.slice(action.index + action.length));
}

function nominalAction(text: string, action: Span): boolean {
  return /^(?:结果|结论|报告|记录|数据|方案|计划|任务|工作|要求|文档|纪要)/.test(text.slice(action.index + action.length));
}

function candidateSegments(facts: ResumeFacts, rule: CompiledTaskEvidence): CandidateSegment[] {
  const output: CandidateSegment[] = [];
  for (const line of facts.sources) {
    if (line.section === '技能' || line.section === '教育经历') continue;
    let start = 0;
    const push = (from: number, to: number) => {
      const raw = line.text.slice(from, to);
      const leading = raw.length - raw.trimStart().length;
      const text = raw.trim();
      if (!text) return;
      const source = { ...line, start: line.start + from + leading, end: line.start + from + leading + text.length, text };
      const patternHit = rule.patterns?.some((pattern) => pattern.test(text));
      const structuredHit = rule.objects && rule.actions &&
        matches(text, rule.actions).length > 0 && matches(text, rule.objects).length > 0;
      if (patternHit || structuredHit) output.push({ source });
    };
    for (const match of line.text.matchAll(/但(?:是)?|不过|然而/g)) {
      const index = match.index ?? 0;
      push(start, index);
      if (/^(?:未|没有|尚未)(?:能)?完成(?:[。！!]|$)/.test(line.text.slice(index + match[0].length))) {
        const previous = output[output.length - 1];
        if (previous && previous.source.end <= line.start + index + 1) previous.blocked = true;
      }
      start = index + match[0].length;
    }
    push(start, line.text.length);
  }
  return output;
}

function moodBeforeAction(before: string, actionText: string): 'completed' | 'pending' | 'actual' | 'negated' {
  if (NEGATIVE_LEAD.test(before) || ABILITY_ONLY_LEAD.test(before)) return 'negated';
  const directPending = pendingLead(before, actionText) || /已将[^，,但不过然而]{0,10}$/.test(before) ||
    /(?:待到|等)[^，,但不过然而]{0,20}(?:再|后|才能|才)[^，,但不过然而]{0,10}$/.test(before) ||
    ONLY_CONDITION_SCOPE.test(before) || ONLY_CONDITION_LEAD.test(before) || WAIT_CONDITION_SCOPE.test(before) ||
    /(?:我可以|我能|我会)[^，,但不过然而]{0,12}$/.test(before) ||
    /已(?:经)?(?:安排|计划|列入|纳入|排入|规划)[^，,但不过然而]{0,10}$/.test(before);
  if (directPending) return 'pending';
  if (COMPLETED_LEAD.test(before)) return 'completed';
  if (CONDITIONAL_LEAD.test(before) || CONDITIONAL_SCOPE.test(before) || PENDING_SCOPE.test(before)) return 'pending';
  return 'actual';
}

function pendingReason(before: string): string {
  return CONDITIONAL_LEAD.test(before) || CONDITIONAL_SCOPE.test(before) ||
    ONLY_CONDITION_SCOPE.test(before) || ONLY_CONDITION_LEAD.test(before) || WAIT_CONDITION_SCOPE.test(before)
    ? '这句话只写了执行条件，未说明本人已经完成对应动作。'
    : '这句话只写了计划、待办或执行前提，未说明本人已经完成对应动作。';
}

function incompleteAfterAction(text: string, action: Span): boolean {
  const after = text.slice(action.index + action.length, action.index + action.length + OBJECT_WINDOW);
  const status = /(?:尚未|未|没有|没|暂未)(?:有)?(?:能)?(?:开始|启动|执行|完成|开展|实施|成功|决定|确定)|已(?:经)?(?:列入|纳入|加入|安排|规划|排入)[^，,]{0,12}(?:计划|日程|规划)|预计[^，,]{0,12}(?:开始|启动|执行|进行|开展)|(?:尚待|尚需|有待|仍需|亟待|待|需要)[^，,]{0,8}(?:开展|进行|开始|启动|执行|实施|完成|等待)|(?:只是|仅|只)[^，,]{0,12}(?:待办|计划|清单)|(?:下一阶段|下一步|下一项|后续|未来|下一轮|下一期)[^，,]{0,6}(?:工作|任务|计划)/;
  for (const rawClause of after.split(/[，,；;]/)) {
    const clause = rawClause.trim();
    if (!clause) continue;
    if (/(?:仍在|尚在|还在)[^，,；;]{0,8}(?:排期|计划|筹备|准备|安排|评审|讨论)/.test(clause)) return true;
    const marker = status.exec(clause);
    if (!marker) continue;
    const prefix = clause.slice(0, marker.index);
    if (/其他|另一|别的/.test(prefix)) continue;
    const prefixActions = [...prefix.matchAll(new RegExp(STRONG_CLAIM_ACTION.source, 'g'))].map((match) => match[0]);
    if (prefixActions.some((item) => !action.text.includes(item))) continue;
    return true;
  }
  return false;
}

function actorForAction(text: string, actionStart: number, actionEnd: number): Actor {
  const embeddedActors = [...text.slice(actionStart, actionEnd).matchAll(ACTOR)];
  if (embeddedActors.some((match) => !SELF_ACTOR.test(match[0]))) return 'other';
  const before = text.slice(0, actionStart);
  const actors = [...before.matchAll(ACTOR)]
    .filter((match) => {
      if (SELF_ACTOR.test(match[0]) && !/^我$/.test(match[0])) return true;
      if (SELF_ACTOR.test(match[0])) return true;
      return !/协助|配合|指导|帮助|参与[^，,]{0,4}$/.test(before.slice(Math.max(0, (match.index ?? 0) - 8), match.index));
    })
    .map((match) => ({ index: match.index ?? 0, text: match[0], self: SELF_ACTOR.test(match[0]) }));
  const nearest = actors.pop();
  if (nearest) {
    if (nearest.self) return 'self';
    const roleEnd = nearest.index + nearest.text.length;
    return /(?:我|本人)(?:是|为|担任)[^，,；;]{0,16}$/.test(before.slice(0, roleEnd)) ? 'self' : 'other';
  }
  const after = text.slice(actionEnd, Math.min(text.length, actionEnd + OBJECT_WINDOW));
  const passive = /由(我|本人|自己|团队|同事|队友|导师|组长|组员|他人|项目组|外部|供应商|厂商|外包|第三方|服务商|项目经理|产品经理|负责人)/.exec(after);
  if (passive) return SELF_ACTOR.test(passive[1]) ? 'self' : 'other';
  if (/(?:的)?(?:是|由|归)[^，,]{0,10}(?:交互负责人|项目负责人|负责人)/.test(after)) return 'ambiguous';
  if (new RegExp(`(?:是|由|归|交给|交由|指派给|分配给|委派给)[^，,]{0,10}(?:${OTHER_ACTOR_TERMS})`).test(after)) return 'other';
  if (/^(?:被|由)(?!我|本人|自己)/.test(text.slice(0, actionStart))) return 'ambiguous';
  return 'unspecified';
}

function objectNearAction(
  text: string,
  action: Span,
  actions: readonly Span[],
  objects: readonly RegExp[],
): Span | undefined {
  const direct = matches(text.slice(action.index, action.index + action.length), objects)[0];
  if (direct) return { ...direct, index: action.index + direct.index };
  const index = actions.indexOf(action);
  const nextAction = actions[index + 1]?.index ?? text.length;
  const previous = actions[index - 1];
  const boundaries = [...text.matchAll(/之后|然后|随后|接着|以后|后|再/g)]
    .map((match) => match.index ?? 0);
  const genericDiagnosis = /^(?:排查|定位|归因|分析|找出|验证)[^，,]{0,18}(?:原因|波动|异常|下降|下滑|突增|偏离)$/.test(action.text);
  const beforeStart = Math.max(
    previous ? previous.index + previous.length : 0,
    genericDiagnosis ? -1 : boundaries.filter((position) => position < action.index).pop() ?? -1,
  );
  const before = text.slice(Math.max(0, beforeStart), action.index).slice(-OBJECT_WINDOW);
  const beforeOffset = Math.max(0, beforeStart, action.index - before.length);
  const preceding = matches(before, objects)[0];
  if (preceding) return { ...preceding, index: beforeOffset + preceding.index };
  const afterBoundary = boundaries.find((position) => position >= action.index + action.length) ?? text.length;
  const comma = text.indexOf('，', action.index + action.length);
  const afterEnd = Math.min(nextAction, afterBoundary, comma >= 0 ? comma : text.length, action.index + action.length + OBJECT_WINDOW);
  const following = matches(text.slice(action.index + action.length, afterEnd), objects)[0];
  return following ? { ...following, index: action.index + action.length + following.index } : undefined;
}

function supportingSource(segment: Source, action: Span, actor: Actor): Source {
  const text = segment.text;
  let from = 0;
  let to = text.length;
  const commas = [...text.matchAll(/[，,]/g)].map((match) => match.index ?? 0);
  const commaBefore = commas.filter((position) => position < action.index).pop() ?? -1;
  const selfIndex = Math.max(text.lastIndexOf('我', action.index), text.lastIndexOf('本人', action.index), text.lastIndexOf('自己', action.index));
  if (actor === 'self' && selfIndex > 0 && OTHER_ACTOR.test(text.slice(0, selfIndex)) && commaBefore >= 0) {
    from = commaBefore + 1;
  } else if (COMPLETED_LEAD.test(text.slice(0, action.index)) && PENDING_SCOPE.test(text.slice(0, Math.max(0, commaBefore))) && commaBefore >= 0) {
    from = commaBefore + 1;
  }
  for (const comma of commas.filter((position) => position >= action.index + action.length)) {
    const nextComma = commas.find((position) => position > comma) ?? text.length;
    const following = text.slice(comma + 1, nextComma);
    if (PENDING_SCOPE.test(following) || FOLLOWING_INCOMPLETE.test(following) || OTHER_ACTOR.test(following)) {
      to = comma;
      break;
    }
  }
  while (from < to && /\s/.test(text[from])) from += 1;
  while (to > from && /\s/.test(text[to - 1])) to -= 1;
  return { ...segment, start: segment.start + from, end: segment.start + to, text: text.slice(from, to) };
}

function verifyConfiguredEvidence(facts: ResumeFacts, rule: CompiledTaskEvidence): Evidence | null {
  const segments = candidateSegments(facts, rule);
  let uncertain: { source: Source; reason: string } | undefined;
  const rememberUncertain = (source: Source, reason: string) => {
    uncertain ??= { source, reason };
  };
  for (const segment of segments) {
    if (segment.blocked) continue;
    const text = segment.source.text;
    if (rule.objects && rule.actions) {
      const actions = actionMatches(text, rule.actions);
      for (const action of actions) {
        if (roleWordAction(text, action) || nominalAction(text, action)) continue;
        const object = objectNearAction(text, action, actions, rule.objects);
        if (!object) continue;
        const before = text.slice(0, action.index);
        const mood = moodBeforeAction(before, action.text);
        if (mood === 'negated') continue;
        if (mood === 'pending') {
          rememberUncertain(segment.source, pendingReason(before));
          continue;
        }
        if (incompleteAfterAction(text, action)) {
          rememberUncertain(segment.source, '原句表明这项工作尚未开始或仍处于待办状态，请说明本人实际完成了哪一步。');
          continue;
        }
        const actor = actorForAction(text, action.index, action.index + action.length);
        if (actor === 'other') {
          rememberUncertain(segment.source, '原句显示具体动作由他人完成，无法确认你负责哪一步。');
          continue;
        }
        if (actor === 'ambiguous') {
          rememberUncertain(segment.source, '简历提到相关动作，但无法确认是否由本人完成，请说明本人实际完成了什么。');
          continue;
        }
        return sourced(supportingSource(segment.source, action, actor), '有经历支持', '简历原句中有可归属本人且已发生的对应动作。');
      }
      continue;
    }
    for (const pattern of rule.patterns ?? []) {
      const claim = matches(text, [pattern])[0];
      if (!claim || roleWordAction(text, claim) || nominalAction(text, claim) || !STRONG_CLAIM_ACTION.test(claim.text)) continue;
      const before = text.slice(0, claim.index);
      const mood = moodBeforeAction(before, claim.text);
      if (mood === 'negated') continue;
      if (mood === 'pending') {
        rememberUncertain(segment.source, pendingReason(before));
        continue;
      }
      if (incompleteAfterAction(text, claim)) {
        rememberUncertain(segment.source, '原句表明这项工作尚未开始或仍处于待办状态，请说明本人实际完成了哪一步。');
        continue;
      }
      const actor = actorForAction(text, claim.index, claim.index + claim.length);
      if (actor === 'other') {
        rememberUncertain(segment.source, '原句显示具体动作由他人完成，无法确认你负责哪一步。');
        continue;
      }
      if (actor === 'ambiguous') {
        rememberUncertain(segment.source, '简历提到相关动作，但无法确认是否由本人完成，请说明本人实际完成了什么。');
        continue;
      }
      return sourced(supportingSource(segment.source, claim, actor), '有经历支持', '简历原句中有可归属本人且已发生的对应动作。');
    }
  }
  return uncertain
    ? { verdict: UNCERTAIN_EVIDENCE_VERDICT, reason: uncertain.reason, status: 'info', line: uncertain.source }
    : null;
}

function taskEvidence(
  key: string,
  label: string,
  facts: ResumeFacts,
  item: ExtractedItem | undefined,
  rules: TaskEvidenceRules,
): Evidence {
  const usable = facts.sources.filter(usableMention);
  const configured = rules.get(key) ?? BUILT_IN_TASK_EVIDENCE_RULES.get(key);
  if (configured) {
    const verified = verifyConfiguredEvidence(facts, configured);
    if (verified) return verified;
    if (key === 'task:metric-anomaly') {
      const nearby = taskEvidence('task:metric-monitoring', '指标监控', facts, item, rules);
      if (nearby.status === 'meet') {
        return sourced(nearby.line!, '部分相关', '有指标监控的证据，简历未体现异常排查。', 'info');
      }
    }
    if (key.startsWith('sql:')) {
      const mention = usable.find(({ text }) => SQL.test(text));
      if (mention) return sourced(mention, UNCERTAIN_EVIDENCE_VERDICT, '简历提到 SQL，但未体现这项具体任务。', 'info');
    }
    return missing('简历未提及与这项任务对应的实际动作。');
  }
  if (key.startsWith('task:') && !knownTask(key)) return unavailable();
  if (item?.field === 'skill' && item.uncertain && !item.alternatives?.length) {
    return { verdict: '待人工核对', reason: '暂不能可靠地比对这项要求，请查看岗位原文并核对实际经历。', status: 'unknown' };
  }
  const task = toolTaskFor(item?.quote ?? '');
  const alternatives = item?.alternatives ?? [];
  const toolMention = (text: string, tool: string) => tool === 'SQL' ? SQL.test(text) : usesTool(text, tool);
  if (alternatives.length || (task && item?.field === 'skill' && !knownTask(key) && key !== 'sql:advanced')) {
    const options = alternatives.length ? alternatives : [item!.value];
    const comparison = task ? toolTaskEvidence[task] : null;
    const actual = comparison && facts.sources.flatMap(positiveParts).find(({ text }) =>
      action.test(text) && comparison.test(text) && options.some(tool => toolMention(text, tool)));
    if (actual) return sourced(actual, '有经历支持', '简历原句中有与岗位任务对应的实际动作。');
    const mention = usable.find(({text}) => options.some(tool => toolMention(text, tool)));
    return mention ? sourced(mention, '仅提及', '简历提到了相关工具，但未体现这项要求对应的实际任务。', 'info') : missing();
  }
  if (knownTask(key)) return missing('简历未提及与这项任务对应的实际动作。');
  if (key.startsWith('sql:')) {
    const line = usable.find((l) => SQL.test(l.text));
    return line ? sourced(line, '仅提及', '简历提到 SQL；岗位未明确具体任务，不能确认任务匹配。', 'info') : missing();
  }
  if (key.startsWith('excel:') || key.startsWith('tool:') || key.startsWith('skill:')) {
    const tool = key.startsWith('excel:') ? 'Excel' : item?.value ?? label;
    const task = key.split(':')[2];
    const terms = key === 'excel:pivot' ? /透视表/ : task === 'clean' ? /清洗/ :
      task === 'modeling' ? /建模|训练.{0,5}模型/ : task === 'visualization' ? /可视化|仪表盘|图表/ : null;
    const direct = terms && facts.sources.flatMap(positiveParts).find(({ text }) => usesTool(text, tool) && terms.test(text) && action.test(text));
    if (direct) return sourced(direct, '有经历支持', '简历原句中有与岗位任务对应的实际动作。');
    const line = facts.tools.find((fact) => fact.name.toLowerCase() === tool.toLowerCase())?.source ??
      usable.find((l) => tool !== 'R' && usesTool(l.text, tool));
    return line ? sourced(line, '仅提及', '简历提到了该工具或技能，未据此推断具体任务或熟练程度。', 'info') : missing();
  }
  return missing();
}

function qualification(item: ExtractedItem, facts: ResumeFacts): Evidence {
  const lines = facts.sources;
  if (item.field === 'graduation') {
    const accepted: string[] = item.value.match(/20\d{2}/g) ?? [];
    if (!accepted.length) return missing();
    const educationYears = facts.graduation.filter(({ source }) => source.section === '教育经历');
    const candidates = educationYears.length ? educationYears : facts.graduation;
    const distinctYears = new Set(candidates.map(({ year }) => year));
    if (distinctYears.size > 1) return missing('简历有多个毕业年份，请确认当前投递所对应的届别。');
    const candidate = candidates[0];
    if (!candidate) return missing('简历没有明确写出毕业届别或预计毕业年份。');
    const { year: actual, source: line } = candidate;
    if (!accepted.includes(actual)) return sourced(line, item.requirement === 'preferred' ? '未体现优先条件' : '届别需核对', `简历注明 ${actual} 年，请与岗位接受的届别对照。`, 'info');
    return sourced(line, item.requirement === 'preferred' ? '符合优先条件' : '有资料支持', '简历注明的毕业年份与岗位一致。', item.requirement === 'preferred' ? 'bonus' : 'meet');
  }
  if (item.field === 'education') {
    const degree = /博士|硕士|研究生|本科|专科|大专/;
    const line = facts.education.find(({text}) => degree.test(text));
    return line ? sourced(line, '有学历信息', /统招/.test(item.value) && !/统招/.test(line.text) ? '简历有学历信息，未明确写明统招，请核对。' : '简历有学历原文，请结合岗位要求核对。', 'info') : missing();
  }
  if (item.field === 'enrollment') {
    const line = lines.find(({text}) => /在校生|在读|当前在校/.test(text) && !/不在读|非在校/.test(text));
    return line ? sourced(line, '有资料支持', '简历明确写有在读或在校。') : missing('简历没有明确说明是否在校。');
  }
  if (item.field === 'major') {
    const majors = item.value.split(/[、，,\/]/).map((v) => v.replace(/等相关专业|相关专业|专业$/g, '').trim()).filter((v) => v.length >= 2);
    const line = lines.find(({text,section}) => (section === '教育经历' || /专业[：:]|本科|硕士/.test(text)) && majors.some((m) => text.includes(m)));
    if (line) return sourced(line, '有资料支持', '简历教育信息中出现岗位列举的专业。');
    const education = facts.education.find(({text}) => /专业[：:]|(?:本科|硕士|博士|专科)/.test(text));
    return education ? sourced(education, '专业待核对', '简历有教育信息，未找到岗位列举的专业，是否属于相关专业需核对。', 'info')
      : missing('无法确认专业是否属于岗位所说的相关专业。');
  }
  if (item.field === 'days' || item.field === 'duration') {
    const day = item.field === 'days';
    const value = item.value.normalize('NFKC');
    const minWords = /至少|最少|不少于|不低于/;
    const wantsMin = minWords.test(item.qualifier ?? value) || minWords.test(value);
    const num = (v: string) => /^[0-9]+(?:[.][0-9]+)?$/.test(v) ? Number(v) : ({ 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 } as Record<string, number>)[v];
    const n = '(?:[0-9]+(?:[.][0-9]+)?|[一二两三四五六七八九十]+)';
    const unit = day ? '天|日' : '个?月';
    const count = new RegExp(`(${n})\\s*(?:${unit})`);
    const requested = value.match(count);
    const eligible = day ? /每周.{0,10}(?:可|能|最多|仅).{0,10}(?:到岗|到班|出勤)|(?:可|能|到岗时间).{0,8}每周/
      : /(?:可|能|最多).{0,8}(?:连续)?实习|(?:可|能).{0,10}(?:个?月).{0,5}实习/;
    const sources = lines.filter(({ text }) => eligible.test(text) && count.test(text));
    if (!sources.length) return missing('简历未明确该岗位所需的可用时间。');
    if (sources.length > 1 && new Set(sources.map(({ text }) => text.match(count)?.[1])).size > 1) {
      return missing('简历写了不同的可用时间，请先核对。');
    }
    const line = sources[0];
    const supplied = line.text.match(count);
    const hasRange = /[\d一二两三四五六七八九十]\s*[~～–—至到-]\s*[\d一二两三四五六七八九十]/.test(line.text + ' ' + value);
    if (!item.uncertain && item.requirement !== 'preferred' && !/优先|加分|或/.test(item.quote) && wantsMin && !hasRange && requested && supplied && !/视情况|待定|大约|左右|可能/.test(line.text)) {
      const required = num(requested[1]), available = num(supplied[1]);
      if (Number.isFinite(required) && Number.isFinite(available)) {
        if (available < required && !minWords.test(line.text) && !/不低于|超过|多于|至少/.test(line.text)) return sourced(line, '不满足', '简历明确写出的可用时间低于岗位最低要求。', 'unmet');
        if (available >= required && !/最多|不超过|至多/.test(line.text)) return sourced(line, '有资料支持', '简历明确写出的可用时间达到岗位最低要求。');
      }
    }
    return sourced(line, '有可用时间信息', '简历给出了时间信息，仍需与岗位原文核对。', 'info');
  }
  return missing();
}

function applySupplement(
  row: FitResult,
  item: ExtractedItem,
  capKey: string | undefined,
  capLabel: string | undefined,
  base: Evidence,
  supplements: SupplementMap,
  rules: TaskEvidenceRules,
): Evidence & { source: 'resume' | 'user' | 'none'; supplement?: FitResult['supplement'] } {
  const supplement = supplements[row.id];
  if (supplement && !validateSupplement(supplement.kind, supplement.value)) {
    if (supplement.kind === 'days' || supplement.kind === 'duration') {
      const synthetic =
        supplement.kind === 'days'
          ? `每周可到岗 ${supplement.value} 天`
          : `可连续实习 ${supplement.value} 个月`;
      const evidence = qualification(item, extractResumeFacts(synthetic));
      const status = evidence.status === 'unknown' ? 'info' : evidence.status;
      const verdict =
        status === 'meet' ? '满足' : status === 'unmet' ? '不满足' : '证据待核对';
      return {
        ...evidence,
        status,
        verdict,
        reason: `根据用户补充（${formatSupplement(supplement)}）：${evidence.reason}`,
        source: 'user',
        supplement: { kind: supplement.kind, value: supplement.value },
      };
    }

    const evidence = capKey
      ? taskEvidence(capKey, capLabel ?? row.label, extractResumeFacts(supplement.value), item, rules)
      : item.field === 'duty'
        ? missing('这条职责暂无可靠的自动匹配规则。')
        : qualification(item, extractResumeFacts(supplement.value));
    const unverifiable = evidence.verdict === UNVERIFIABLE_VERDICT;
    const vague = evidence.status === 'unknown';
    const status: FitResult['status'] = vague || unverifiable ? 'info' : evidence.status;
    const shownValue = status === 'meet' && evidence.line ? evidence.line.text : supplement.value;
    const verdict = unverifiable
      ? UNVERIFIABLE_VERDICT
      : status === 'meet'
        ? capKey
          ? '有补充经历'
          : '有补充证据'
        : status === 'unmet'
          ? '不满足'
          : status === 'bonus'
            ? '符合优先条件'
            : '证据待核对';
    return {
      ...evidence,
      status,
      verdict,
      reason: unverifiable
        ? `根据用户补充（${shownValue}）：${evidence.reason}`
        : `根据用户补充（${shownValue}）：${
            vague ? '还没有形成可核对的具体经历。' : evidence.reason
          }`,
      source: 'user',
      supplement: { kind: 'text', value: shownValue },
    };
  }

  if (base.status === 'info') {
    return {
      ...base,
      verdict:
        base.verdict === '专业待核对' || base.verdict === UNVERIFIABLE_VERDICT
          ? base.verdict
          : '证据待核对',
      source: base.line ? 'resume' : 'none',
    };
  }
  return { ...base, source: base.line ? 'resume' : 'none' };
}

export function matchResume(
  job: Job,
  base: FitEvaluation,
  confirmedText: string,
  supplements: SupplementMap = {},
  options: MatchResumeOptions = {},
): FitEvaluation {
  const facts = extractResumeFacts(confirmedText);
  const rules: TaskEvidenceRules = options.taskEvidence ?? new Map();
  const hasInput = Boolean(confirmedText.trim()) || Object.keys(supplements).length > 0;
  const caps = new Map(base.capabilities.map((c: CapabilityRequirement) => [`cap:${c.key}`, c]));
  const items = new Map(job.items.map((item) => [item.id, item]));
  const results: FitResult[] = [];
  for (const row of base.results) {
    const item = row.itemId ? items.get(row.itemId) : undefined;
    if (!item) continue;
    const cap = caps.get(row.id);
    const baseEvidence = !confirmedText ? { verdict: '尚未导入简历', reason: '导入并确认简历后，才会查找证据。', status: 'unknown' as const } :
      cap ? taskEvidence(cap.key, cap.label, facts, item, rules) : item.field === 'duty' ? missing('这条职责暂无可靠的自动匹配规则。') : qualification(item, facts);
    const evidence = applySupplement(row, item, cap?.key, cap?.label, baseEvidence, supplements, rules);
    results.push({
      ...row,
      profileValue: baseEvidence.line ? `${baseEvidence.line.section}：${baseEvidence.line.text}` : '暂无简历证据',
      status: item.requirement === 'preferred' && evidence.status === 'meet' ? 'bonus' : evidence.status,
      verdict: evidence.verdict,
      reason: evidence.reason,
      evidenceSource: evidence.source,
      supplement: evidence.supplement,
    });
    if (cap?.key === 'task:metric-anomaly' && monitoring.test(item.quote)) {
      const relatedBase = confirmedText
        ? taskEvidence('task:metric-monitoring', '指标监控', facts, item, rules)
        : { verdict: '尚未导入简历', reason: '导入并确认简历后，才会查找证据。', status: 'unknown' as const };
      const relatedRow = { ...row, id: 'resume:metric-monitoring', label: '指标监控', requirement: '岗位任务 · 指标监控', exercise: undefined };
      const related = applySupplement(relatedRow, item, 'task:metric-monitoring', '指标监控', relatedBase, supplements, rules);
      results.push({
        ...relatedRow,
        profileValue: relatedBase.line ? `${relatedBase.line.section}：${relatedBase.line.text}` : '暂无简历证据',
        status: related.status,
        verdict: related.verdict,
        reason: related.reason,
        evidenceSource: related.source,
        supplement: related.supplement,
      });
    }
  }
  const unmet = results.filter((r) => r.status === 'unmet');
  const unknown = results.filter((r) => r.status === 'unknown');
  const supported = results.filter((r) => r.status === 'meet' || r.status === 'bonus');
  return { ...base, resumeBased: true, results, unmet, unknown,
    weakSkills: results.filter((r) => r.group === 'skill' && r.status !== 'meet'),
    bonus: results.filter((r) => r.group === 'bonus'),
    profileFilled: hasInput,
    headline: hasInput
      ? `${supported.length} 项有证据支持，${unknown.length} 项信息不足${unmet.length ? `，${unmet.length} 项明确不满足` : ''}`
      : '导入简历后查看逐项证据',
  };
}

// A specific task with weak evidence comes before one already supported by the resume.
export function rankResumePractice(result: FitResult, broad: boolean): number {
  const evidenceGap = result.status === 'unknown' ? 3 : result.status === 'info' ? 2 : 0;
  return broad ? 1 : 10 + evidenceGap;
}
