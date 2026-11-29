import type { ClaimFacts, RuleDecision } from './types';

const OTHER_ACTOR = /团队|同事|队友|导师|老师|组长|组员|小组|他人|项目组|同组成员|外部|供应商|厂商|厂家|外包|第三方|服务商|项目经理|产品经理|负责人|同学|实习生|主管|总监|设计师|工程师|实验室工程师|师兄|师姐|学长|班长|队长|维修师傅|师傅|分析专员|运营|研发|数据负责人/;
const PENDING = /计划|打算|准备|下周|下月|下一阶段|下一步|下一项|下一周期|下一实验周期|下个实验周期|后续|未来|尚未|没开始|未开始|待办|仍待|尚待|有待|安排在下|只有[^。；;]{0,40}(?:才能|才|方可)|等[^。；;]{0,40}(?:才能|再|后)|假设|假如|如果/;
const NEGATED = /未(?:能)?(?:开始|启动|完成|开展|执行|实施|关联|合并|计算|做|去重|筛选|查询|统计|汇总|搭建|构建|设计|建立|优化|调整|修改|分析|排查|迭代|重绘|修订|重排|安排|梳理|评估|衡量|验证|实验|测试|接入|连接|调试|联调|标定|校准|装配)|没有(?:开始|完成|做|使用|调整|修改|分析|排查)|没(?:有)?(?:开始|完成|做|使用)|不曾|无需/;
const COMPLETED = /已(?:经)?|完成(?:了)?|做了|做过|[^，,]{0,4}了/;
const SEQUENCE_BOUNDARY = /后|然后|随后|接着|再/;

export interface TargetCondition {
  label: string;
  pattern: RegExp;
  conflict?: RegExp;
}

export interface TargetRequirement {
  action: RegExp;
  object: RegExp;
  requiredObjects?: string[];
  qualifier?: RegExp;
  conditions?: TargetCondition[];
  actionLabel: string;
  objectLabel: string;
  qualifierLabel?: string;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function deriveTarget(jd: string): TargetRequirement {
  if (/SQL/i.test(jd) && /联表|关联查询|多表|join/i.test(jd)) {
    return { action: /联表|关联查询|多表|join/i, object: /SQL/i, actionLabel: '联表查询', objectLabel: 'SQL' };
  }
  if (/SQL/i.test(jd) && /去重/i.test(jd)) {
    return { action: /去重|count\s*\(\s*distinct/i, object: /SQL/i, actionLabel: '去重', objectLabel: 'SQL' };
  }
  if (/传感器|温湿度|采集模块|串口/.test(jd)) {
    return {
      action: /联调|调试|标定|校准|接入|连接|定位|排查/,
      object: /传感器|温湿度|温度传感器|采集模块|串口设备|通信模块/,
      actionLabel: '传感器联调与调试',
      objectLabel: jd.match(/传感器|温湿度|采集模块|串口/)?.[0] ?? '传感器',
    };
  }
  if (/指标.{0,6}体系|指标体系|指标口径/.test(jd)) {
    return {
      action: /搭建|构建|设计|建立/,
      object: /指标体系|指标口径|数据.{0,6}体系/,
      actionLabel: '搭建指标体系',
      objectLabel: jd.match(/指标体系|指标口径|数据.{0,6}体系/)?.[0] ?? '指标体系',
    };
  }
  if (/需求|功能/.test(jd) && /优先级|排序|排期|取舍/.test(jd)) {
    return {
      action: /优先级|排序|排期|取舍/,
      object: /需求|功能|排期/,
      actionLabel: '需求优先级排序',
      objectLabel: jd.match(/需求|功能/)?.[0] ?? '需求',
    };
  }
  if (/功能|产品/.test(jd) && /效果|影响|价值|成功指标/.test(jd)) {
    return {
      action: /衡量|评估|验证|判断|实验|测试/,
      object: /功能|产品|上线/,
      actionLabel: '衡量功能效果',
      objectLabel: jd.match(/功能|产品/)?.[0] ?? '功能',
    };
  }
  if (/原型|交互|页面|流程/.test(jd) && /用户反馈|用户访谈|可用性测试|用户测试/.test(jd)) {
    return {
      action: /优化|迭代|调整|改进|修改|重绘|重构|修订|设计/,
      object: /原型|交互|页面|流程/,
      conditions: [{ label: '用户反馈或用户研究', pattern: /用户反馈|用户访谈|试用反馈|可用性测试|用户测试|访谈反馈/, conflict: /活动预算|商业预算|项目预算|技术债务/ }],
      actionLabel: '根据用户反馈迭代原型',
      objectLabel: jd.match(/原型|交互|页面|流程/)?.[0] ?? '原型',
    };
  }
  if (/移动端|手机端|H5|活动页|落地页|报名页/.test(jd) && /信息层级|内容层级|信息架构|视觉层级/.test(jd)) {
    return {
      action: /设计|优化|调整|重构|安排|梳理|重排/,
      object: /信息层级|内容层级|信息架构|视觉层级|信息顺序|内容顺序/,
      qualifier: /移动端|手机端|H5/,
      conditions: [{ label: '移动端', pattern: /移动端|手机端|H5/, conflict: /桌面端|PC端|电脑端/ }],
      actionLabel: '移动端信息层级设计',
      objectLabel: jd.match(/信息层级|内容层级|信息架构|视觉层级/)?.[0] ?? '信息层级',
      qualifierLabel: jd.match(/移动端|手机端|H5/)?.[0] ?? '移动端',
    };
  }
  if (/漏斗|转化路径|转化环节/.test(jd)) {
    return {
      action: /分析|拆解|优化|监控|提升|排查/,
      object: /漏斗|转化路径|转化环节/,
      actionLabel: '分析转化漏斗',
      objectLabel: jd.match(/漏斗|转化路径|转化环节/)?.[0] ?? '漏斗',
    };
  }
  if (/支付转化率|转化率|订单量|活跃率|留存率/.test(jd) && /异常|波动|下降|下滑/.test(jd)) {
    const objectLabel = jd.match(/支付转化率|转化率|订单量|活跃率|留存率/)?.[0] ?? '指标';
    return {
      action: /排查|定位|归因|分析|找出|验证/,
      object: new RegExp(escapeRegExp(objectLabel)),
      actionLabel: `排查${objectLabel}异常`,
      objectLabel,
    };
  }
  return { action: /$^/, object: /$^/, actionLabel: '目标动作', objectLabel: '目标对象' };
}

export interface ResolvedTarget {
  target: TargetRequirement | null;
  text: string;
  source: string;
  reason?: string;
}

function unresolved(reason: string): ResolvedTarget {
  return { target: null, text: '', source: 'unresolved', reason };
}

function currentMetricObjects(rule: RuleDecision): { metrics: string[]; source: string } | null {
  const metricPattern = /支付转化率|转化率|订单量|活跃率|留存率|复购率/g;
  const structured = [...new Set(`${rule.itemQualifier ?? ''} ${rule.itemValue ?? ''} ${rule.capabilityLabel ?? ''}`.match(metricPattern) ?? [])];
  if (structured.length > 0) return { metrics: structured, source: 'capability:metric-anomaly+structured-object' };
  const quote = rule.itemQuote ?? rule.capabilityQuote ?? '';
  const actionMetrics: string[] = [];
  for (const clause of quote.split(/[，,；;]|并且|同时|并/)) {
    if (!/排查|定位|归因|分析|找出|验证/.test(clause)) continue;
    actionMetrics.push(...clause.match(metricPattern) ?? []);
  }
  const metrics = [...new Set(actionMetrics)];
  if (metrics.length > 0) return { metrics, source: 'capability:metric-anomaly+action-fragment' };
  const fallback = [...new Set(quote.match(metricPattern) ?? [])];
  return fallback.length === 1 ? { metrics: fallback, source: 'capability:metric-anomaly+single-object' } : null;
}

export function resolveTarget(rule: RuleDecision): ResolvedTarget {
  if (!rule.itemId) return unresolved('没有找到当前结果对应的 JD 条目');
  const key = rule.capabilityKey ?? '';
  const itemText = [rule.itemQualifier, rule.itemValue].filter(Boolean).join(' ');
  const quote = rule.itemQuote ?? rule.capabilityQuote ?? '';

  if (key === 'sql:join' || rule.sqlType === 'join') {
    return { target: deriveTarget('SQL 联表查询'), text: 'SQL 联表查询', source: `capability:${key || 'sqlType:join'}` };
  }
  if (key === 'sql:dedupe' || rule.sqlType === 'dedupe') {
    return { target: deriveTarget('SQL 去重'), text: 'SQL 去重', source: `capability:${key || 'sqlType:dedupe'}` };
  }
  if (key === 'sql:basic') {
    return { target: { action: /查询|筛选|检索|select/i, object: /SQL/i, actionLabel: 'SQL 查询', objectLabel: 'SQL' }, text: 'SQL 查询', source: 'capability:sql:basic' };
  }
  if (key === 'sql:retention') {
    return { target: { action: /留存|计算|分析|统计|跟踪/i, object: /SQL/i, conditions: [{ label: '次日留存', pattern: /次日留存|次日.{0,6}留存/, conflict: /只(?:计算|统计|分析|跟踪)?[^，,]{0,8}(?:七日留存|当月留存|当日留存)/ }], actionLabel: 'SQL 留存计算', objectLabel: 'SQL 留存' }, text: 'SQL 留存计算', source: 'capability:sql:retention' };
  }

  if (key === 'task:metric-anomaly' || rule.taskKey === 'metric-anomaly') {
    const resolved = currentMetricObjects(rule);
    if (!resolved) return unresolved('无法定位异常排查动作对应的具体指标');
    return {
      target: {
        action: /排查|定位|归因|分析|找出|验证/,
        object: new RegExp(resolved.metrics.map(escapeRegExp).join('|')),
        requiredObjects: resolved.metrics,
        actionLabel: `排查${resolved.metrics.join('、')}异常`,
        objectLabel: resolved.metrics.join('、'),
      },
      text: `排查${resolved.metrics.join('、')}异常`,
      source: resolved.source,
    };
  }
  if (key === 'task:metric-system' || rule.taskKey === 'metric-system') {
    return { target: deriveTarget('搭建业务指标体系'), text: '搭建业务指标体系', source: `capability:${key || 'taskKey:metric-system'}` };
  }
  if (key === 'task:requirement-priority' || rule.taskKey === 'requirement-priority') {
    return { target: deriveTarget('需求优先级排序'), text: '需求优先级排序', source: `capability:${key || 'taskKey:requirement-priority'}` };
  }
  if (key === 'task:prototype-iteration' || rule.taskKey === 'prototype-iteration') {
    return { target: deriveTarget('根据用户反馈迭代原型'), text: '根据用户反馈迭代原型', source: `capability:${key || 'taskKey:prototype-iteration'}` };
  }
  if (key === 'task:mobile-hierarchy' || rule.taskKey === 'mobile-hierarchy') {
    const qualifier = `${rule.itemQualifier ?? ''} ${rule.itemValue ?? ''} ${rule.capabilityLabel ?? ''} ${quote}`.match(/移动端|手机端|H5/)?.[0];
    if (!qualifier) return unresolved('移动端条目缺少端侧限定词');
    return { target: deriveTarget(`${qualifier}信息层级设计`), text: `${qualifier}信息层级设计`, source: 'capability:mobile-hierarchy+item' };
  }
  if (key === 'task:feature-impact' || rule.taskKey === 'feature-impact') {
    return { target: deriveTarget('衡量功能上线后的效果'), text: '衡量功能上线后的效果', source: `capability:${key || 'taskKey:feature-impact'}` };
  }
  if (key === 'task:funnel-analysis' || rule.taskKey === 'funnel-analysis') {
    return { target: deriveTarget('分析活动报名漏斗'), text: '分析活动报名漏斗', source: `capability:${key || 'taskKey:funnel-analysis'}` };
  }
  if (key === 'task:sensor-debug' || rule.taskKey === 'sensor-debug') {
    return { target: deriveTarget('传感器联调与调试'), text: '传感器联调与调试', source: `capability:${key || 'taskKey:sensor-debug'}` };
  }

  if (itemText && itemText !== 'SQL') {
    const target = deriveTarget(itemText);
    if (target.action.source !== '$^') return { target, text: itemText, source: 'item-value' };
  }
  return unresolved('无法仅凭当前条目的结构化字段确定目标动作和对象');
}

interface Clause {
  text: string;
  start: number;
}

function splitClauses(text: string): Clause[] {
  const clauses: Clause[] = [];
  let start = 0;
  for (const match of text.matchAll(/[，,；;]|但(?:是)?|不过|然而|并且|并(?=准备|计划|打算|尚未|未|没有|下一步|保留|维持|保持|使用|仍)|同时|后(?![续再])/g)) {
    const index = match.index ?? 0;
    clauses.push({ text: text.slice(start, index), start });
    start = index + match[0].length;
  }
  clauses.push({ text: text.slice(start), start });
  return clauses.map((clause) => {
    const leading = clause.text.length - clause.text.trimStart().length;
    return { text: clause.text.trim(), start: clause.start + leading };
  }).filter((clause) => clause.text);
}

function roleFor(text: string): ClaimFacts['role'] {
  if (/独立/.test(text)) return 'independent';
  if (/参与/.test(text)) return 'participant';
  if (/协助|配合|负责整理|负责记录|负责同步|负责收|负责搬运/.test(text)) return 'assistant';
  if (/只看|旁听|看了过程|只负责记录|只整理|只同步|只保管|只校对|只做了展示|只做展示/.test(text)) return 'observer';
  if (/负责|主导|完成/.test(text)) return 'owner';
  return 'unspecified';
}

function actorFor(clause: Clause, actionStart: number, inherited?: ClaimFacts['actor']): ClaimFacts['actor'] {
  const local = clause.text.slice(0, actionStart);
  const actors = [...local.matchAll(new RegExp(OTHER_ACTOR.source + '|我|本人|自己', 'g'))];
  const nearest = actors.pop();
  if (nearest) return /^(?:我|本人|自己)$/.test(nearest[0]) ? 'self' : 'other';
  if (/是[^，,]{1,16}$/.test(local)) return 'other';
  const after = clause.text.slice(actionStart);
  if (/由(?:我|本人|自己)/.test(after)) return 'self';
  if (/由(?!我|本人|自己)[^，,]{1,16}(?:独立)?(?:完成|操作|执行|负责)/.test(after)) return 'other';
  if (/(?:留给|交给|交由|转交|委派|指派|分配给)(?!我|本人|自己)[^，,]{1,16}/.test(after)) return 'other';
  if (/(?:交给|交由|转交|委派|指派|分配给)[^，,]{0,16}(?:团队|同事|导师|组长|组员|小组|总监|主管|经理|负责人|工程师|设计师|分析师|厂家|师傅|师兄|师姐|同学|实习生|专员|运营|研发)/.test(after)) return 'other';
  if (/由[^，,]{0,16}(?:团队|同事|导师|组长|组员|小组|总监|主管|经理|负责人|工程师|设计师|分析师|厂家|师傅|师兄|师姐|同学|实习生|专员|运营|研发)/.test(after)) return 'other';
  if (/是[^，,]{0,16}(?:团队|同事|导师|组长|组员|小组|总监|主管|经理|负责人|工程师|设计师|分析师|厂家|师傅|师兄|师姐|同学|实习生|专员|运营|研发)[^，,]{0,8}做的/.test(after)) return 'other';
  if (/是[^，,]{1,16}(?:排查|定位|分析|调试|完成|做)的/.test(after)) return 'other';
  return inherited ?? 'unspecified';
}

function objectFor(clause: Clause, actionStart: number, actionEnd: number, target: TargetRequirement): { object: string; objects: string[]; qualifier: string } {
  const qualifier = target.qualifier ? clause.text.match(target.qualifier)?.[0] ?? '' : '';
  const collect = (text: string) => [...new Set(text.match(new RegExp(target.object.source, target.object.flags.includes('g') ? target.object.flags : `${target.object.flags}g`)) ?? [])];
  const direct = collect(clause.text.slice(actionStart, actionEnd));
  if (direct.length > 0) return { object: direct[0], objects: direct, qualifier };
  const after = clause.text.slice(actionEnd);
  const afterBoundary = after.search(/后|然后|随后|接着|再|时|用|作为|作|对照|参考|只是|仅/);
  const afterObjects = collect(afterBoundary >= 0 ? after.slice(0, afterBoundary) : after);
  if (afterObjects.length > 0) return { object: afterObjects[0], objects: afterObjects, qualifier };
  const before = clause.text.slice(0, actionStart);
  const boundaryIndex = Math.max(...['后', '然后', '随后', '接着', '再'].map((marker) => before.lastIndexOf(marker)));
  const beforeObjects = collect(boundaryIndex >= 0 ? before.slice(boundaryIndex + 1) : before);
  return { object: beforeObjects[0] ?? '', objects: beforeObjects, qualifier };
}

function conditionsFor(clause: Clause, target: TargetRequirement): ClaimFacts['conditions'] {
  const conditions = target.conditions ?? (target.qualifier ? [{ label: target.qualifierLabel ?? '必要限定', pattern: target.qualifier }] : []);
  return conditions.map((condition) => ({
    label: condition.label,
    status: condition.pattern.test(clause.text)
      ? 'met'
      : condition.conflict?.test(clause.text)
        ? 'conflict'
        : 'missing',
  }));
}

export function extractClaims(text: string, target: TargetRequirement): ClaimFacts[] {
  const claims: ClaimFacts[] = [];
  let inheritedActor: ClaimFacts['actor'] | undefined;
  for (const clause of splitClauses(text)) {
    if (/会|会议/.test(clause.text) && /只(?:负责)?(?:操作投影|签到)|旁听/.test(clause.text)) continue;
    const actionMatches = [...clause.text.matchAll(new RegExp(target.action.source, target.action.flags.includes('g') ? target.action.flags : `${target.action.flags}g`))];
    if (actionMatches.length === 0) continue;
    for (const match of actionMatches) {
      const actionStart = match.index ?? 0;
      const actionEnd = actionStart + match[0].length;
      const actor = actorFor(clause, actionStart, inheritedActor);
      inheritedActor = actor;
      const object = objectFor(clause, actionStart, actionEnd, target);
      let completion: ClaimFacts['completion'] = 'actual';
      if (NEGATED.test(clause.text)) completion = 'negated';
      else if (PENDING.test(clause.text)) completion = 'pending';
      else if (COMPLETED.test(clause.text)) completion = 'completed';
      claims.push({
        clause: clause.text,
        start: clause.start + actionStart,
        end: clause.start + actionEnd,
        actor,
        role: roleFor(clause.text),
        action: match[0],
        object: object.object,
        matchedObjects: object.objects,
        qualifier: object.qualifier,
        conditions: conditionsFor(clause, target),
        completion,
      });
    }
  }
  return claims;
}

export function claimHypothesis(target: TargetRequirement, claim: ClaimFacts): string {
  const scope = claim.role === 'participant'
    ? `求职者参与了${target.objectLabel}的${target.actionLabel}，原文职责为「${claim.clause}」`
    : claim.role === 'assistant'
      ? `求职者协助${target.objectLabel}的${target.actionLabel}，原文职责为「${claim.clause}」`
      : `求职者本人已经${claim.completion === 'completed' ? '完成' : '执行'}${target.objectLabel}的${target.actionLabel}，原文为「${claim.clause}」`;
  return scope;
}
