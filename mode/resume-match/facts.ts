export type Section = '教育经历' | '技能' | '实践经历' | '其他';
export interface Source { text: string; section: Section; start: number; end: number }
export interface TaskFact { key: string; source: Source }
export interface ResumeFacts {
  sources: Source[];
  education: Source[];
  graduation: { year: string; source: Source }[];
  tasks: TaskFact[];
  tools: { name: string; source: Source }[];
}
const heading = /^(教育(?:经历|背景)|学历|专业技能|技能(?:特长|证书)?|技术栈|项目(?:经历|经验)|实习(?:经历|经验)|工作经历|实践经历|在校经历|校园经历|个人(?:信息|简介|总结)|基本信息|自我评价|求职意向)\s*(?=[:：]|$)/;
const privacy = /^(?:[\s•·-]*)(?:姓名|姓\s*名|电\s*话|手\s*机|电子邮箱|邮箱|联系方式|出生年月|性别|民族)\s*[:：]/;
const metric = /指标|转化率|留存率|点击率|销售额|流量|订单量|活跃率/;
const monitoring = /监控|监测|追踪|跟踪|周报|日报|月报|看板/;
const anomaly = /异常|下降|下滑|突增|波动|偏离/;
const diagnosis = /排查|定位.{0,16}原因|定位到|归因|验证.{0,12}原因|分析.{0,12}(?:原因|异常|波动)|找出.{0,12}原因/;
export const SQL = /\b(?:SQL|MySQL|PostgreSQL|SQLite|Oracle)\b/i;
const negative = /(?:未(?:曾|能|实际|完成|开展|做|参与|使用|涉及|负责|独立|对|进行|分析|排查|去重|调试|检查|核对|标定|校准|定位|记录|整理|查看|操作|连接|接线)|没(?:有)?(?:做|参与|使用|进行|分析|排查|去重|调试|检查|核对|标定|校准|定位|记录|整理|查看|操作|连接)|不曾|不会|无需|尚未|无.{0,5}经验|希望|计划(?:学习|开展)|仅了解|待学习|学习目标)/;
const otherActor = '(?:团队|同事|队友|导师|组员|他人|项目组|同组成员|外部|供应商|厂商|外包|第三方|服务商)';
const otherAction = '(?:负责|完成|实现|开展|主导|调试|检查|核对|使用|用|进行|处理|排查|定位|记录|整理|操作|维护|维修|标定|校准)';
const attributedToOthers = new RegExp(`(?:${otherActor})(?:共同)?${otherAction}|由${otherActor}`);
const futureAction = '(?:调试|检查|核对|标定|校准|定位|排查|接入|连接|测试|操作|维护|分析|使用|完成|负责|参与)';
const futureTime = '(?:下周[一二三四五六日天]?|本周[一二三四五六日天]?|下个?月|下月|明天|后天|稍后|之后|以后|未来|近期|明年|年底)';
const startPlanMarker = '(?:计划|打算|想要|希望|未来|后续|下一步|拟(?:于|在|将|进行|开展|学习)?|准备(?:学习|开展|进行|去|做|参加|调试|检查|核对|标定|要)?)';
const pendingMarker = `(?:${startPlanMarker}|需要|亟待|待定|尚需|尚待|有待|仍需|预计|预定)`;
const futureLeadPattern = `(?:将(?:要|会)|将于|将在|将对(?:[^，,]{0,6})?|将(?:于|在)?${futureTime}|${futureTime}(?:才|再|会|将|要)*)$`;
const singleModalPattern = '(?:待|需|应|须)(?:尽快|定期|重新|再次|进一步|后续|及时)?$';
const plannedStart = new RegExp(
  `^(?:${startPlanMarker}|将(?:要|会)?(?:于|在)?${futureTime}?(?:才|再|会|将|要)*(?=${futureAction})|将对[^，,]{0,6}(?=${futureAction})|${futureTime}(?:才|再|会|将|要)*(?=${futureAction}))`,
);

/** Pending/future markers directly before an action, judged per action rather than per clause. */
export function pendingLead(text: string, actionText = ''): boolean {
  return new RegExp(`(?:${pendingMarker})[^，,]{0,16}$|${futureLeadPattern}|${singleModalPattern}`).test(text) ||
    (/将$/.test(text) && new RegExp(`^(?:${futureAction})`).test(actionText));
}
const abilityOnly = /^(?:[-•*\d.\s]+)?(?:熟悉|了解|掌握|精通|擅长|了解过)/;
const uncertainActor = /^(?:被|由)(?!我|本人|自己)/;
export const action = /使用|用|通过|完成|实现|编写|开发|搭建|建立|设计|构建|制作|生成|执行|负责|分析|处理|排查|定位|追踪|监控|统计|清洗|去重|汇总|绘制|计算|撰写|对接|提出|优化|交付|推动/;

function sourceLines(text: string): Source[] {
  let section: Section = '其他';
  const output: Source[] = [];
  for (const match of text.matchAll(/[^\r\n；;。]+/g)) {
    const trimmed = match[0].trim();
    if (!trimmed || privacy.test(trimmed)) continue;
    const h = heading.exec(trimmed);
    const header = h?.[1] ?? '';
    if (h) section = /教育|学历/.test(header) ? '教育经历' : /技能|技术栈/.test(header) ? '技能'
      : /项目|实习|工作|实践|在校|校园/.test(header) ? '实践经历' : '其他';
    const value = h ? trimmed.slice(h[0].length).replace(/^[:：]\s*/, '') : trimmed;
    if (!value || privacy.test(value)) continue;
    const start = match.index + match[0].indexOf(trimmed) + trimmed.length - value.length;
    output.push({ text: value, section, start, end: start + value.length });
  }
  return output;
}

function usableClause(body: string): boolean {
  return !negative.test(body) && !attributedToOthers.test(body) && !abilityOnly.test(body) && !plannedStart.test(body);
}

const clauseSeparator = /[，,]|(?<!不)但(?:是)?|不过|然而/g;

export function positiveClauses(line: Source): Source[] {
  if (line.section === '技能' || line.section === '教育经历') return [];
  const output: Source[] = [];
  let segmentStart = 0;
  const pushSegment = (from: number, to: number) => {
    const rawSegment = line.text.slice(from, to);
    const raw = rawSegment.trim();
    if (!raw) return;
    const lead = /^(?:而|且|同时|另外|另)\s*/.exec(raw);
    const body = lead ? raw.slice(lead[0].length) : raw;
    if (!body || !usableClause(body)) return;
    const leading = rawSegment.length - rawSegment.trimStart().length;
    const bodyStart = from + leading + (lead?.[0].length ?? 0);
    output.push({
      ...line,
      start: line.start + bodyStart,
      end: line.start + bodyStart + body.length,
      text: body,
    });
  };
  for (const match of line.text.matchAll(clauseSeparator)) {
    const index = match.index ?? 0;
    pushSegment(segmentStart, index);
    segmentStart = index + match[0].length;
  }
  pushSegment(segmentStart, line.text.length);
  return output;
}

export function positiveParts(line: Source): Source[] {
  if (line.section === '技能' || line.section === '教育经历') return [];
  const clauses = [...line.text.matchAll(/[^，,]+/g)];
  const output: Source[] = [];
  let carry: Source | undefined;
  for (const clause of clauses) {
    const body = clause[0].trim();
    if (!body) continue;
    if (!usableClause(body)) {
      if (carry) output.push(carry);
      carry = undefined;
      continue;
    }
    const start = line.start + clause.index + clause[0].indexOf(body);
    const end = start + body.length;
    carry = carry ? { ...carry, end, text: line.text.slice(carry.start - line.start, end - line.start) }
      : { ...line, start, end, text: body };
  }
  if (carry) output.push(carry);
  return output;
}

export const usableMention = (line: Source): boolean => !negative.test(line.text) && !attributedToOthers.test(line.text);
const taskRules: Record<string, (t: string) => boolean> = {
  'task:metric-monitoring': (t) => metric.test(t) && monitoring.test(t),
  'task:metric-anomaly': (t) => metric.test(t) && anomaly.test(t) && diagnosis.test(t),
  'task:metric-system': (t) => /搭建|构建|设计|建立/.test(t) && /指标.{0,6}体系|指标口径/.test(t),
  'task:problem-decompose': (t) => /拆解|定位|分析/.test(t) && /业务问题/.test(t) && /建议|方案|策略/.test(t),
  'task:data-modeling': (t) => /沉淀|构建|设计|建立|开发/.test(t) && /数据模型|数据产品/.test(t),
  'task:business-collab': (t) => /业务方|相关团队/.test(t) && /沟通|对接|协作/.test(t) && /上线|落地|交付/.test(t),
  'task:requirement-priority': (t) =>
    /需求|功能/.test(t) && /优先级|排序|取舍|排期|RICE/.test(t),
  'task:feature-impact': (t) =>
    /功能|产品|上线/.test(t) && /效果|影响|价值|成功指标/.test(t) && /衡量|评估|验证|判断|实验|A\/B|AB/.test(t),
  'task:prototype-iteration': (t) =>
    /可用性测试|用户测试|用户反馈|用户访谈/.test(t) &&
    /原型|交互|页面|流程/.test(t) &&
    /优化|迭代|调整|改进|修改/.test(t),
  'task:mobile-hierarchy': (t) =>
    /移动端|手机端|活动页|落地页|报名页|H5/.test(t) &&
    /信息层级|视觉层级|信息架构|内容层级|页面信息|信息太多|快速理解|报名按钮|视觉重点/.test(t),
  'task:funnel-analysis': (t) =>
    /漏斗|转化路径|转化环节/.test(t) && /分析|拆解|优化|监控|提升|排查/.test(t),
  'sql:dedupe': (t) => SQL.test(t) && /去重|count\s*\(\s*distinct/i.test(t),
  'sql:join': (t) => SQL.test(t) && /联表|关联查询|多表|\bjoin\b/i.test(t),
  'sql:basic': (t) => SQL.test(t) && /查询|筛选|检索|\bselect\b/i.test(t),
  'sql:retention': (t) => SQL.test(t) && /留存/.test(t) && /计算|分析|统计|跟踪/.test(t),
};
export const knownTask = (key: string): boolean => Object.hasOwn(taskRules, key);

const sqlTool = '(?:SQL|MySQL|PostgreSQL|SQLite|Oracle)';
const metricObject = '指标|转化率|留存率|点击率|销售额|流量|订单量|活跃率';
const metricAnomaly = '异常|下降|下滑|突增|波动|偏离';

export const BUILT_IN_TASK_EVIDENCE: Record<string, Omit<TaskEvidenceInput, 'key'>> = {
  'task:metric-monitoring': {
    patterns: ['监控|监测|追踪|跟踪|周报|日报|月报|看板'],
    objects: [metricObject],
    actions: ['监控|监测|追踪|跟踪|制作|统计|汇总'],
  },
  'task:metric-anomaly': {
    patterns: [metricAnomaly],
    objects: [metricObject],
    actions: [
      '(?:排查|定位|归因|分析|找出|验证)[^，,但不过然而]{0,18}(?:原因|异常|波动|下降|下滑|突增|偏离)',
    ],
  },
  'task:metric-system': {
    patterns: ['指标体系|指标口径|数据.{0,6}体系'],
    objects: ['指标体系|指标口径|数据.{0,6}体系'],
    actions: ['搭建|构建|设计|建立'],
  },
  'task:problem-decompose': {
    patterns: ['业务问题'],
    objects: ['业务问题'],
    actions: ['拆解|定位|分析'],
  },
  'task:data-modeling': {
    patterns: ['数据模型|数据产品'],
    objects: ['数据模型|数据产品'],
    actions: ['沉淀|构建|设计|建立|开发'],
  },
  'task:business-collab': {
    patterns: ['业务方|相关团队'],
    objects: ['业务方|相关团队'],
    actions: ['沟通|对接|协作'],
  },
  'task:requirement-priority': {
    patterns: ['需求|功能|排期'],
    objects: ['需求|功能|排期'],
    actions: ['优先级|排序|取舍|排期|RICE'],
  },
  'task:feature-impact': {
    patterns: ['功能|产品|上线|A/B|AB'],
    objects: ['功能|产品|上线'],
    actions: ['衡量|评估|验证|判断|实验|测试'],
  },
  'task:prototype-iteration': {
    patterns: ['试用反馈|用户反馈|可用性测试|用户测试|用户访谈|反馈'],
    objects: ['原型|交互|页面|流程'],
    actions: ['优化|迭代|调整|改进|修改|重绘|重构|修订|设计'],
  },
  'task:mobile-hierarchy': {
    patterns: ['移动端|手机端|活动页|落地页|报名页|H5'],
    objects: ['移动端|手机端|活动页|落地页|报名页|H5'],
    actions: ['设计|优化|调整|重构|安排|梳理|重排'],
  },
  'task:funnel-analysis': {
    patterns: ['漏斗|转化路径|转化环节'],
    objects: ['漏斗|转化路径|转化环节'],
    actions: ['分析|拆解|优化|监控|提升|排查'],
  },
  'sql:dedupe': {
    patterns: [sqlTool],
    objects: [sqlTool],
    actions: ['去重|count\\s*\\(\\s*distinct'],
  },
  'sql:join': {
    patterns: [sqlTool],
    objects: [sqlTool],
    actions: ['联表|关联查询|多表|join'],
  },
  'sql:basic': {
    patterns: [sqlTool],
    objects: [sqlTool],
    actions: ['查询|筛选|检索|select'],
  },
  'sql:retention': {
    patterns: [sqlTool],
    objects: [sqlTool],
    actions: ['(?:计算|分析|统计|跟踪)[^，,但不过然而]{0,10}留存'],
  },
};

export interface TaskEvidenceInput {
  key: string;
  patterns?: readonly string[];
  objects?: readonly string[];
  actions?: readonly string[];
}

export interface CompiledTaskEvidence {
  patterns?: readonly RegExp[];
  objects?: readonly RegExp[];
  actions?: readonly RegExp[];
}

export type TaskEvidenceRules = ReadonlyMap<string, CompiledTaskEvidence>;
export const UNVERIFIABLE_VERDICT = '暂无法自动核对';
export const UNCERTAIN_EVIDENCE_VERDICT = '证据待核对';
export { uncertainActor };

function compilePatterns(patterns: readonly string[] | undefined): RegExp[] {
  return (patterns ?? []).flatMap((pattern) => {
    try {
      return [new RegExp(pattern, 'i')];
    } catch {
      return [];
    }
  });
}

/** First definition wins; invalid patterns are skipped without dropping the task. */
export function compileTaskEvidence(inputs: readonly TaskEvidenceInput[]): TaskEvidenceRules {
  const rules = new Map<string, CompiledTaskEvidence>();
  for (const input of inputs) {
    const key = input.key;
    if (!key || rules.has(key)) continue;
    const patterns = compilePatterns(input.patterns);
    const objects = compilePatterns(input.objects);
    const actions = compilePatterns(input.actions);
    const structured = objects.length > 0 && actions.length > 0;
    if (!structured && patterns.length === 0) continue;
    rules.set(key, {
      ...(patterns.length ? { patterns } : {}),
      ...(structured ? { objects, actions } : {}),
    });
  }
  return rules;
}

export const BUILT_IN_TASK_EVIDENCE_RULES = compileTaskEvidence(
  Object.entries(BUILT_IN_TASK_EVIDENCE).map(([key, rule]) => ({ key, ...rule })),
);

const toolNames = ['SQL', 'MySQL', 'PostgreSQL', 'SQLite', 'Oracle', 'Python', 'Excel', 'Power BI', 'Tableau', 'SPSS', 'SAS', 'Stata', 'Hive', 'Spark', 'Hadoop', 'R', 'Git', 'Linux', 'Java', 'C++'];
function matchesTool(text: string, label: string): boolean {
  if (label === 'Excel' && /电子表格/.test(text)) return true;
  if (label === 'Power BI' && /\bpower\s*bi\b/i.test(text)) return true;
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![a-z\\d])${escaped}(?![a-z\\d])`, label === 'R' ? '' : 'i').test(text);
}
export function extractResumeFacts(text: string): ResumeFacts {
  const sources = sourceLines(text);
  const education = sources.filter(({ text, section }) => section === '教育经历' || /学历|学位|(?:本科|硕士|博士)在读|在校生|统招/.test(text));
  const graduation = sources.flatMap((source) => {
    const year = /(?:预计|预期)?\s*(20\d{2})\s*年\s*(?:\d{1,2}\s*月\s*)?(?:预计\s*)?毕业|(?:预计|预期)?毕业(?:时间)?\s*[:：]?\s*(20\d{2})|(?:^|[\s，,：:（(])(20\d{2})\s*届(?:\s*毕业生)?/.exec(source.text)?.slice(1).find(Boolean);
    if (source.section === '实践经历' || source.section === '技能' || !year || /预计取消|无法毕业|未毕业/.test(source.text)) return [];
    return [{ year, source }];
  });
  const tasks: TaskFact[] = [];
  const seen = new Set<string>();
  for (const line of sources.flatMap(positiveParts)) {
    for (const [key, test] of Object.entries(taskRules)) {
      if (!test(line.text)) continue;
      const id = key + ':' + line.text.normalize('NFKC').replace(/\s+/g, ' ').trim();
      if (seen.has(id)) continue;
      seen.add(id);
      tasks.push({ key, source: line });
    }
  }
  const tools = toolNames.flatMap((name) => {
    const source = sources.find((line) => usableMention(line) && matchesTool(line.text, name));
    return source ? [{ name, source }] : [];
  });
  return { sources, education, graduation, tasks, tools };
}
