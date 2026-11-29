import assert from 'node:assert/strict';
import { analyzeJob, practiceForSelection, prepareAnalysisJob } from './index';
import { SCENARIO_BANK } from '../practice-bank';
import { createPracticeCatalog } from '../practice-catalog';
import { bindPracticeBasis } from '../practice-basis';
import { UNVERIFIABLE_VERDICT } from '../resume-match';

const metric = SCENARIO_BANK.find(scenario => scenario.id === 'metric-anomaly')!;
const easyMetric = { ...metric, id: 'metric-anomaly-intro', title: '按渠道定位异常', difficulty: '入门' as const };
const catalog = createPracticeCatalog([metric, easyMetric, { ...metric, title: '不得覆盖的草稿' }]);
assert.deepEqual(catalog.forTask('task:metric-anomaly').map(s => s.id), [metric.id, easyMetric.id]);
assert.equal(catalog.forTask('task:metric-anomaly', '入门')[0]?.id, easyMetric.id);
assert.equal(catalog.forTask('task:metric-anomaly')[0]?.title, metric.title);
assert.equal(catalog.forCapability('skill:figma', 'Figma').length, 0);

const raw = { id: 'mixed', name: '双任务岗位', rawText: '负责监控支付转化率并排查异常波动。负责需求优先级排序和排期取舍。' };
const initial = analyzeJob({ job: raw, resumeText: '统招本科在读，预计 2027 年毕业。' });
const metricRowId = 'cap:task:metric-anomaly';
const multi = analyzeJob({
  job: initial.job,
  resumeText: '统招本科在读，预计 2027 年毕业。',
  bank: { scenarios: [...SCENARIO_BANK, easyMetric] },
});
const metricChoices = multi.practiceByResult.get(metricRowId) ?? [];
assert.deepEqual(
  metricChoices.map(choice => choice.basis.practice.id).sort(),
  [metric.id, easyMetric.id].sort(),
  '同一行应保留旧题并追加新题',
);
assert.ok(practiceForSelection(multi, metricRowId, { kind: 'scenario', id: metric.id }));
assert.ok(practiceForSelection(multi, metricRowId, { kind: 'scenario', id: easyMetric.id }));
assert.equal(multi.primaryPractice?.basis.practice.id, metric.id, '未指定难度时首推保留正式题');
const priority = initial.evaluation.results.find(r => r.label === '需求排序')!;
assert.equal(initial.recommendation.scenarioId, metric.id);
assert.equal(initial.primaryPractice?.basis.practice.id, metric.id);
assert.ok(priority);
assert.equal(
  practiceForSelection(initial, priority.id, { kind: 'scenario', id: 'requirement-priority' })?.basis.jdQuote,
  '负责需求优先级排序和排期取舍',
);
assert.equal(practiceForSelection(initial, priority.id, { kind: 'scenario', id: metric.id }), null);
assert.equal(bindPracticeBasis(initial.job, initial.evaluation, 'missing-row', { kind: 'scenario', id: metric.id }), null);
const supplemented = analyzeJob({
  job: initial.job,
  resumeText: '统招本科在读。',
  supplements: { [priority.id]: { kind: 'text', value: '完成需求优先级排序，综合用户收益和开发成本决定先做报名页修复。', updatedAt: '2026-11-27T00:00:00Z' } },
  bank: { scenarios: [...SCENARIO_BANK, easyMetric] },
  preferredDifficulty: '入门',
});
const primary = supplemented.primaryPractice;
assert.equal(primary?.basis.practice.id, easyMetric.id);
assert.equal(supplemented.practiceByResult.get(primary!.basis.resultId)?.length, 2);
assert.equal(primary?.basis.evidence.supplement, null);
const priorityBasis = practiceForSelection(supplemented, priority.id, { kind: 'scenario', id: 'requirement-priority' })?.basis;
assert.equal(priorityBasis?.evidence.source, 'user');
assert.match(priorityBasis?.evidence.supplement?.value ?? '', /完成需求优先级排序/);
const metricBasis = practiceForSelection(supplemented, metricRowId, { kind: 'scenario', id: metric.id })?.basis;
assert.equal(metricBasis?.evidence.supplement, null, '需求排序的补充不应出现在指标异常行');
assert.equal(supplemented.job, initial.job, '复用已提取岗位与条目 ID');

const trialRaw = { id: 'trial', name: '固件实习', rawText: '负责排查固件升级后设备间歇性掉线。' };
const firmware = { ...easyMetric, id: 'firmware-test', title: '固件掉线排查', taskTags: ['task:firmware-test'] };
const trialBank = { scenarios: [...SCENARIO_BANK, firmware], extraTaskPatterns: [
  { key: 'firmware-test', label: '固件掉线排查', patterns: ['固件升级.{0,15}掉线'] },
] };
assert.equal(analyzeJob({ job: trialRaw, resumeText: '' }).primaryPractice, null);
assert.equal(analyzeJob({ job: trialRaw, resumeText: '', bank: trialBank }).primaryPractice?.scenario?.id, firmware.id);
assert.equal(analyzeJob({ job: { ...trialRaw, rawText: '熟悉 C 语言。' }, resumeText: '', bank: trialBank }).primaryPractice, null);

const sqlJob = prepareAnalysisJob({ id: 'sql', name: 'SQL 实习', rawText: '必须使用 SQL 对报名数据进行分组去重。' });
const sql = analyzeJob({ job: sqlJob, resumeText: '' });
assert.deepEqual(sql.primaryPractice?.basis.practice, { kind: 'sql', id: 2 });
assert.match(sql.primaryPractice?.basis.jdQuote ?? '', /分组去重/);

const sensorJds = [
  { id: 'sensor-a', name: '传感器 A', rawText: '负责传感器联调。' },
  { id: 'sensor-b', name: '传感器 B', rawText: '负责调试传感器并定位通信异常。' },
];
const sensorAnalyses = sensorJds.map((job) => analyzeJob({ job, resumeText: '' }));
assert.deepEqual(
  sensorAnalyses.map((analysis) => analysis.recommendation.scenarioId),
  ['sensor-debug-sample', 'sensor-debug-sample'],
  '两种 JD 写法推荐同一道联调题',
);
assert.match(sensorAnalyses[0].recommendation.basis?.requirement ?? '', /负责传感器联调/);
assert.match(sensorAnalyses[1].recommendation.basis?.requirement ?? '', /负责调试传感器并定位通信异常/);
assert.deepEqual(
  sensorAnalyses.map((analysis) =>
    analysis.evaluation.capabilities.find((capability) => capability.label === '传感器联调')?.key),
  ['task:sensor-debug', 'task:sensor-debug'],
);

const sensorPositive = analyzeJob({
  job: sensorJds[0],
  resumeText: '项目经历\n负责温湿度传感器联调，检查接线并核对采样配置。',
});
const sensorPositiveRow = sensorPositive.evaluation.results.find((row) => row.id === 'cap:task:sensor-debug');
assert.equal(sensorPositiveRow?.status, 'meet');
assert.match(sensorPositiveRow?.profileValue ?? '', /负责温湿度传感器联调/);

const sensorCounterexamples = [
  '负责办公室台灯维修，检查接线并更换插头。',
  '计划调试传感器，计划检查接线。',
  '同事调试传感器，我整理会议记录。',
  '未调试传感器，仅记录会议。',
  '将调试传感器并定位通信异常。',
  '记录传感器的序列号并调试办公室台灯。',
  '拟调试传感器。',
  '后续检查传感器接线。',
  '同事完成传感器调试，我负责会议纪要。',
  '未对传感器进行调试，只记录了序列号。',
  '将于下周调试传感器。',
  '传感器需要调试，我只负责记录。',
  '记录传感器的序列号后调试办公室台灯。',
  '下周才会调试传感器。',
  '登记传感器编号之后，再调试办公室台灯。',
  '尚需对传感器进行标定。',
  '预计明天完成传感器调试。',
  '有待完成传感器标定。',
  '预定周五调试传感器。',
  '预计完成传感器调试后排查传感器故障。',
  '计划先调试传感器，再排查通信故障。',
  '预计下周复测但尚未完成标定。',
];
for (const text of sensorCounterexamples) {
  const analysis = analyzeJob({ job: sensorJds[1], resumeText: `项目经历\n${text}` });
  const row = analysis.evaluation.results.find((item) => item.id === 'cap:task:sensor-debug');
  assert.notEqual(row?.status, 'meet', text);
  assert.notEqual(row?.verdict, '有经历支持', text);
}

const sensorCalibration = analyzeJob({
  job: sensorJds[1],
  resumeText: '项目经历\n将传感器接入采集模块并完成标定。',
});
const sensorCalibrationRow = sensorCalibration.evaluation.results.find(
  (row) => row.id === 'cap:task:sensor-debug',
);
assert.equal(sensorCalibrationRow?.status, 'meet', '将传感器接入采集模块并完成标定不是未来计划');
assert.match(sensorCalibrationRow?.profileValue ?? '', /将传感器接入采集模块并完成标定/);

const completedCalibration = analyzeJob({
  job: sensorJds[1],
  resumeText: '项目经历\n已完成传感器标定，下周将复测。',
});
const completedCalibrationRow = completedCalibration.evaluation.results.find(
  (row) => row.id === 'cap:task:sensor-debug',
);
assert.equal(completedCalibrationRow?.status, 'meet');
assert.match(completedCalibrationRow?.profileValue ?? '', /已完成传感器标定/);
assert.doesNotMatch(completedCalibrationRow?.profileValue ?? '', /复测/);

const completedAfterPending = analyzeJob({
  job: sensorJds[1],
  resumeText: '项目经历\n尚需复测，但已完成传感器标定。',
});
const completedAfterPendingRow = completedAfterPending.evaluation.results.find(
  (row) => row.id === 'cap:task:sensor-debug',
);
assert.equal(completedAfterPendingRow?.status, 'meet');
assert.match(completedAfterPendingRow?.profileValue ?? '', /已完成传感器标定/);
assert.doesNotMatch(completedAfterPendingRow?.profileValue ?? '', /尚需复测/);

const completedAfterEstimate = analyzeJob({
  job: sensorJds[1],
  resumeText: '项目经历\n预计下周复测但传感器已完成标定。',
});
const completedAfterEstimateRow = completedAfterEstimate.evaluation.results.find(
  (row) => row.id === 'cap:task:sensor-debug',
);
assert.equal(completedAfterEstimateRow?.status, 'meet');
assert.match(completedAfterEstimateRow?.profileValue ?? '', /传感器已完成标定/);
assert.doesNotMatch(completedAfterEstimateRow?.profileValue ?? '', /预计下周复测/);

const sensorSynonyms = [
  '对温湿度传感器进行联调，完成采样配置核对。',
  '用串口日志定位传感器通信故障。',
  '完成传感器标定并记录结果。',
];
for (const text of sensorSynonyms) {
  const analysis = analyzeJob({ job: sensorJds[1], resumeText: `项目经历\n${text}` });
  const row = analysis.evaluation.results.find((item) => item.id === 'cap:task:sensor-debug');
  assert.equal(row?.status, 'meet', text);
}

const mixedAttribution = analyzeJob({
  job: sensorJds[1],
  resumeText: '项目经历\n同事负责接线，我用串口日志定位传感器通信异常。',
});
const mixedRow = mixedAttribution.evaluation.results.find((row) => row.id === 'cap:task:sensor-debug');
assert.equal(mixedRow?.status, 'meet');
assert.match(mixedRow?.profileValue ?? '', /我用串口日志定位传感器通信异常/);
assert.doesNotMatch(mixedRow?.profileValue ?? '', /同事负责接线/);

const ambiguousAttribution = analyzeJob({
  job: sensorJds[1],
  resumeText: '项目经历\n被安排调试传感器。',
});
const ambiguousRow = ambiguousAttribution.evaluation.results.find((row) => row.id === 'cap:task:sensor-debug');
assert.equal(ambiguousRow?.status, 'info');
assert.equal(ambiguousRow?.verdict, '证据待核对');

const sensorSupplementNegative = analyzeJob({
  job: sensorJds[1],
  resumeText: '',
  supplements: {
    'cap:task:sensor-debug': {
      kind: 'text',
      value: '计划调试传感器，计划检查接线。',
      updatedAt: '2026-11-28T00:00:00Z',
    },
  },
});
const sensorSupplementNegativeRow = sensorSupplementNegative.evaluation.results.find(
  (row) => row.id === 'cap:task:sensor-debug',
);
assert.equal(sensorSupplementNegativeRow?.evidenceSource, 'user');
assert.notEqual(sensorSupplementNegativeRow?.status, 'meet');
assert.equal(sensorSupplementNegativeRow?.verdict, '证据待核对');
const sensorSupplementPositive = analyzeJob({
  job: sensorJds[1],
  resumeText: '',
  supplements: {
    'cap:task:sensor-debug': {
      kind: 'text',
      value: '负责温湿度传感器联调，检查接线并核对采样配置。',
      updatedAt: '2026-11-28T00:00:00Z',
    },
  },
});
const sensorSupplementPositiveRow = sensorSupplementPositive.evaluation.results.find(
  (row) => row.id === 'cap:task:sensor-debug',
);
assert.equal(sensorSupplementPositiveRow?.status, 'meet');
assert.equal(sensorSupplementPositiveRow?.verdict, '有补充经历');

for (const text of [
  '将调试传感器并定位通信异常。',
  '记录传感器的序列号并调试办公室台灯。',
  '将于下周调试传感器。',
  '传感器需要调试，我只负责记录。',
  '记录传感器的序列号后调试办公室台灯。',
  '下周才会调试传感器。',
  '登记传感器编号之后，再调试办公室台灯。',
  '尚需对传感器进行标定。',
  '预计明天完成传感器调试。',
  '有待完成传感器标定。',
  '预定周五调试传感器。',
  '预计完成传感器调试后排查传感器故障。',
  '计划先调试传感器，再排查通信故障。',
  '预计下周复测但尚未完成标定。',
]) {
  const analysis = analyzeJob({
    job: sensorJds[1],
    resumeText: '',
    supplements: {
      'cap:task:sensor-debug': {
        kind: 'text',
        value: text,
        updatedAt: '2026-11-28T00:00:00Z',
      },
    },
  });
  const row = analysis.evaluation.results.find((item) => item.id === 'cap:task:sensor-debug');
  assert.equal(row?.evidenceSource, 'user', text);
  assert.notEqual(row?.status, 'meet', text);
  assert.notEqual(row?.verdict, '有补充经历', text);
}

const sensorSupplementCompleted = analyzeJob({
  job: sensorJds[1],
  resumeText: '',
  supplements: {
    'cap:task:sensor-debug': {
      kind: 'text',
      value: '预计下周复测但传感器已完成标定。',
      updatedAt: '2026-11-28T00:00:00Z',
    },
  },
});
const sensorSupplementCompletedRow = sensorSupplementCompleted.evaluation.results.find(
  (row) => row.id === 'cap:task:sensor-debug',
);
assert.equal(sensorSupplementCompletedRow?.status, 'meet');
assert.equal(sensorSupplementCompletedRow?.verdict, '有补充经历');
assert.match(sensorSupplementCompletedRow?.supplement?.value ?? '', /传感器已完成标定/);
assert.doesNotMatch(sensorSupplementCompletedRow?.supplement?.value ?? '', /预计下周复测/);

const sensorNegative = analyzeJob({
  job: sensorJds[0],
  resumeText: '技能\n熟悉 C 语言\n了解传感器',
});
const sensorNegativeRow = sensorNegative.evaluation.results.find((row) => row.id === 'cap:task:sensor-debug');
assert.notEqual(sensorNegativeRow?.status, 'meet');
assert.equal(sensorNegativeRow?.verdict, '简历未提及');
const cOnlyJd = analyzeJob({
  job: { id: 'c-only', name: 'C 语言', rawText: '熟悉 C 语言，了解嵌入式开发。' },
  resumeText: '',
});
assert.equal(
  cOnlyJd.evaluation.capabilities.some((capability) => capability.key === 'task:sensor-debug'),
  false,
  '只写熟悉 C 不认定为联调任务',
);

const acousticScenario = { ...easyMetric, id: 'acoustic-sample', title: '声学仿真验证', taskTags: ['task:acoustic-sim'] };
const noRuleBank = {
  scenarios: [...SCENARIO_BANK, acousticScenario],
  extraTaskPatterns: [{ key: 'acoustic-sim', label: '声学仿真验证', patterns: ['声学仿真'] }],
};
const noRule = analyzeJob({
  job: { id: 'no-rule', name: '无规则任务', rawText: '负责声学仿真验证。' },
  resumeText: '项目经历\n负责声学仿真验证。',
  bank: noRuleBank,
});
const noRuleRow = noRule.evaluation.results.find((row) => row.id === 'cap:task:acoustic-sim');
assert.equal(noRuleRow?.status, 'info');
assert.equal(noRuleRow?.verdict, UNVERIFIABLE_VERDICT);
assert.equal(noRule.evaluation.evidenceAdvice, undefined, '无规则条目不计入低证据建议');
assert.equal(noRule.practiceByResult.get('cap:task:acoustic-sim')?.length, 1, '无规则但有题仍可练习');
assert.equal(noRule.recommendation.scenarioId, 'acoustic-sample');
const noRuleSupplemented = analyzeJob({
  job: { id: 'no-rule', name: '无规则任务', rawText: '负责声学仿真验证。' },
  resumeText: '',
  bank: noRuleBank,
  supplements: {
    [noRuleRow!.id]: { kind: 'text', value: '我做过声学仿真验证。', updatedAt: '2026-11-28T00:00:00Z' },
  },
});
const noRuleSupplementedRow = noRuleSupplemented.evaluation.results.find((row) => row.id === noRuleRow?.id);
assert.equal(noRuleSupplementedRow?.evidenceSource, 'user');
assert.equal(noRuleSupplementedRow?.verdict, UNVERIFIABLE_VERDICT);
assert.notEqual(noRuleSupplementedRow?.status, 'meet', '无规则时用户补充不自动判定满足');

const twoNoRule = analyzeJob({
  job: { id: 'two-no-rule', name: '两无规则', rawText: '负责声学仿真验证。负责遥感图像配准。' },
  resumeText: '教育经历\n本科在读',
  bank: {
    extraTaskPatterns: [
      { key: 'acoustic-sim', label: '声学仿真验证', patterns: ['声学仿真'] },
      { key: 'remote-registration', label: '遥感图像配准', patterns: ['遥感图像配准'] },
    ],
  },
});
assert.equal(twoNoRule.evaluation.evidenceAdvice, undefined, '无规则任务不进入建议分母');

const fixedEvidenceCases = [
  { direction: '数据分析', key: 'task:metric-anomaly', jd: '负责监控支付转化率并排查异常波动。', text: '发现支付转化率下降，并按渠道定位原因。', meet: true, quote: '按渠道定位原因' },
  { direction: '数据分析', key: 'sql:dedupe', jd: '必须使用 SQL 对报名数据进行分组去重。', text: '使用 SQL 对报名数据分组去重，统计每个活动的有效人数。', meet: true, quote: '使用 SQL 对报名数据分组去重' },
  { direction: '数据分析', key: 'task:funnel-analysis', jd: '负责分析活动报名漏斗。', text: '按渠道拆解报名漏斗，定位转化率下降集中的环节。', meet: true, quote: '拆解报名漏斗' },
  { direction: '数据分析', key: 'task:metric-anomaly', jd: '负责监控支付转化率并排查异常波动。', text: '预计周五定位支付转化率下降原因。', meet: false },
  { direction: '数据分析', key: 'sql:dedupe', jd: '必须使用 SQL 对报名数据进行分组去重。', text: '使用 SQL 对报名数据分组统计，未对报名数据去重。', meet: false },
  { direction: '数据分析', key: 'task:funnel-analysis', jd: '负责分析活动报名漏斗。', text: '团队已完成漏斗分析，我只负责整理会议纪要。', meet: false },
  { direction: '数据分析', key: 'task:funnel-analysis', jd: '负责分析活动报名漏斗。', text: '了解漏斗分析，但未独立负责过转化路径拆解。', meet: false },
  { direction: '数据分析', key: 'task:metric-anomaly', jd: '负责排查支付转化率异常。', text: '发现订单量异常后，按地区拆解并定位原因', meet: true, quote: '按地区拆解并定位原因' },
  { direction: '数据分析', key: 'task:metric-anomaly', jd: '负责排查支付转化率异常。', text: '假如转化率下降，我会分析波动原因。', meet: false },
  { direction: '数据分析', key: 'sql:join', jd: '必须使用 SQL 联表查询活动与报名数据。', text: '等权限开通才能用 SQL 联表查询。', meet: false },
  { direction: '数据分析', key: 'task:metric-anomaly', jd: '负责排查支付转化率异常。', text: '只有拿到设备数据才能分析支付转化率波动原因。', meet: false },
  { direction: '数据分析', key: 'task:metric-anomaly', jd: '负责排查支付转化率异常。', text: '定位支付转化率下滑原因这件事交给了研发主管。', meet: false },
  { direction: '数据分析', key: 'task:metric-anomaly', jd: '负责排查支付转化率异常。', text: '等财务把数据同步过来，才能排查支付转化率下滑原因。', meet: false, verdict: '证据待核对', reasonIncludes: '执行条件', candidate: '等财务把数据同步过来' },

  { direction: '产品', key: 'task:requirement-priority', jd: '负责需求优先级排序和排期取舍。', text: '完成需求优先级排序，综合用户收益和开发成本决定先做报名页修复。', meet: true, quote: '完成需求优先级排序' },
  { direction: '产品', key: 'task:feature-impact', jd: '负责衡量功能上线后的效果。', text: '设计 A/B 实验验证收藏功能对报名转化率的影响。', meet: true, quote: '验证收藏功能' },
  { direction: '产品', key: 'task:requirement-priority', jd: '负责需求优先级排序和排期取舍。', text: '使用 RICE 模型对功能排期进行取舍。', meet: true, quote: 'RICE 模型对功能排期进行取舍' },
  { direction: '产品', key: 'task:requirement-priority', jd: '负责需求优先级排序和排期取舍。', text: '项目经理独立做了需求排序，我只记录结论。', meet: false },
  { direction: '产品', key: 'task:feature-impact', jd: '负责衡量功能上线后的效果。', text: '计划下周评估新功能对留存率的影响。', meet: false },
  { direction: '产品', key: 'task:feature-impact', jd: '负责衡量功能上线后的效果。', text: '功能效果评估由产品经理完成，我只整理数据。', meet: false },
  { direction: '产品', key: 'task:feature-impact', jd: '负责衡量功能上线后的效果。', text: '功能效果验证交由产品主管负责，我只整理实验结论。', meet: false },
  { direction: '产品', key: 'task:requirement-priority', jd: '负责需求优先级排序和排期取舍。', text: '需求排序已列入计划，预计下周三开始。', meet: false },
  { direction: '产品', key: 'task:prototype-iteration', jd: '根据用户反馈迭代原型。', text: '用户反馈已收集，原型调整尚未开始。', meet: false },
  { direction: '产品', key: 'task:requirement-priority', jd: '负责需求优先级排序和排期取舍。', text: '下季度才会对需求进行优先级排序。', meet: false },
  { direction: '产品', key: 'task:requirement-priority', jd: '负责需求优先级排序和排期取舍。', text: '需求排序是主管做的，我负责会议纪要。', meet: false },
  { direction: '产品', key: 'task:requirement-priority', jd: '负责需求优先级排序和排期取舍。', text: '假设只剩两天排期，我可以给需求排序。', meet: false },
  { direction: '产品', key: 'task:requirement-priority', jd: '负责需求优先级排序和排期取舍。', text: '需求优先级由业务总监排序，我旁听评审。', meet: false },
  { direction: '产品', key: 'task:requirement-priority', jd: '负责需求优先级排序和排期取舍。', text: '需求排序仍在排期中，尚未启动。', meet: false },
  { direction: '产品', key: 'task:requirement-priority', jd: '负责需求优先级排序和排期取舍。', text: '我已完成需求排序，移动端开发尚未启动。', meet: true, quote: '已完成需求排序', exclude: '移动端开发' },
  { direction: '产品', key: 'task:requirement-priority', jd: '负责需求优先级排序和排期取舍。', text: '只有排期确定后，才能进行需求优先级排序。', meet: false },
  { direction: '产品', key: 'task:requirement-priority', jd: '负责需求优先级排序和排期取舍。', text: '需求优先级排序只是写进待办清单，没开始做。', meet: false, verdict: '证据待核对', reasonIncludes: '尚未开始', candidate: '需求优先级排序' },

  { direction: '视觉设计', key: 'task:prototype-iteration', jd: '根据用户反馈迭代原型。', text: '根据试用反馈调整原型里的导航结构。', meet: true, quote: '根据试用反馈调整原型' },
  { direction: '视觉设计', key: 'task:mobile-hierarchy', jd: '负责移动端信息层级设计。', text: '重排移动端报名页的信息层级，突出时间、地点和报名入口。', meet: true, quote: '重排移动端报名页的信息层级' },
  { direction: '视觉设计', key: 'task:prototype-iteration', jd: '根据用户反馈迭代原型。', text: '完成两轮可用性测试后，迭代活动页交互流程。', meet: true, quote: '迭代活动页交互流程' },
  { direction: '视觉设计', key: 'task:prototype-iteration', jd: '根据用户反馈迭代原型。', text: '团队已按反馈迭代原型，我只负责预约访谈。', meet: false },
  { direction: '视觉设计', key: 'task:mobile-hierarchy', jd: '负责移动端信息层级设计。', text: '计划优化移动端报名页的信息层级。', meet: false },
  { direction: '视觉设计', key: 'task:prototype-iteration', jd: '根据用户反馈迭代原型。', text: '根据用户访谈修改桌面端海报配色，未调整原型或交互流程。', meet: false },
  { direction: '视觉设计', key: 'task:mobile-hierarchy', jd: '负责移动端信息层级设计。', text: '移动端页面层级优化尚待开展。', meet: false },
  { direction: '视觉设计', key: 'task:prototype-iteration', jd: '根据用户反馈迭代原型。', text: '组织用户访谈后，修订原型的注册流程。', meet: true, quote: '修订原型的注册流程' },
  { direction: '视觉设计', key: 'task:prototype-iteration', jd: '根据用户反馈迭代原型。', text: '如果收到反馈，我会修改原型。', meet: false },
  { direction: '视觉设计', key: 'task:prototype-iteration', jd: '根据用户反馈迭代原型。', text: '按用户反馈修改原型是下一阶段工作。', meet: false },
  { direction: '视觉设计', key: 'task:prototype-iteration', jd: '根据用户反馈迭代原型。', text: '设计师根据用户反馈优化了页面原型，我只负责记录。', meet: false },
  { direction: '视觉设计', key: 'task:prototype-iteration', jd: '根据用户反馈迭代原型。', text: '按反馈修改原型的是交互负责人。', meet: false, verdict: '证据待核对' },
  { direction: '视觉设计', key: 'task:prototype-iteration', jd: '根据用户反馈迭代原型。', text: '我是该项目的交互负责人，按用户反馈修改了原型', meet: true, quote: '按用户反馈修改了原型' },
  { direction: '视觉设计', key: 'task:prototype-iteration', jd: '根据用户反馈迭代原型。', text: '页面原型由视觉设计师优化，我只负责记录。', meet: false },
  { direction: '视觉设计', key: 'task:prototype-iteration', jd: '根据用户反馈迭代原型。', text: '同组的实习生根据试用反馈调整了原型，我负责更新文档。', meet: false },
  { direction: '视觉设计', key: 'task:prototype-iteration', jd: '根据用户反馈迭代原型。', text: '修改原型是需求文档里要求的下一项工作，要根据用户反馈进行。', meet: false },
  { direction: '视觉设计', key: 'task:prototype-iteration', jd: '根据用户反馈迭代原型。', text: '同组实习生更新文档，我根据试用反馈调整了原型。', meet: true, quote: '我根据试用反馈调整了原型' },
  { direction: '视觉设计', key: 'task:prototype-iteration', jd: '根据用户反馈迭代原型。', text: '同组同学整理反馈，我据此调整了报名页原型。', meet: true, quote: '我据此调整了报名页原型' },

  { direction: '电子信息', key: 'task:sensor-debug', jd: '负责调试传感器并定位通信异常。', text: '负责温湿度传感器联调，检查接线并核对采样配置。', meet: true, quote: '负责温湿度传感器联调' },
  { direction: '电子信息', key: 'task:sensor-debug', jd: '负责调试传感器并定位通信异常。', text: '用串口日志定位传感器通信故障。', meet: true, quote: '用串口日志定位传感器通信故障' },
  { direction: '电子信息', key: 'task:sensor-debug', jd: '负责调试传感器并定位通信异常。', text: '将传感器接入采集模块并完成标定。', meet: true, quote: '将传感器接入采集模块并完成标定' },
  { direction: '电子信息', key: 'task:sensor-debug', jd: '负责调试传感器并定位通信异常。', text: '待到货后再调试传感器。', meet: false },
  { direction: '电子信息', key: 'task:sensor-debug', jd: '负责调试传感器并定位通信异常。', text: '记录传感器编号以后调试台灯。', meet: false },
  { direction: '电子信息', key: 'task:sensor-debug', jd: '负责调试传感器并定位通信异常。', text: '预计完成传感器调试后排查故障。', meet: false },
  { direction: '电子信息', key: 'task:sensor-debug', jd: '负责调试传感器并定位通信异常。', text: '将传感器接入串口，逐项核对通信参数。', meet: true, quote: '将传感器接入串口' },
  { direction: '电子信息', key: 'task:sensor-debug', jd: '负责调试传感器并定位通信异常。', text: '等实验室开放后再调试传感器。', meet: false },
  { direction: '电子信息', key: 'task:sensor-debug', jd: '负责调试传感器并定位通信异常。', text: '传感器已完成标定，实际操作由实验室工程师完成。', meet: false },
  { direction: '电子信息', key: 'task:sensor-debug', jd: '负责调试传感器并定位通信异常。', text: '同事负责接线，我用串口日志定位传感器通信异常', meet: true, quote: '我用串口日志定位传感器通信异常' },
  { direction: '电子信息', key: 'task:sensor-debug', jd: '负责调试传感器并定位通信异常。', text: '已完成标定，下周复测', meet: true, quote: '已完成标定' },
  { direction: '电子信息', key: 'task:sensor-debug', jd: '负责调试传感器并定位通信异常。', text: '要等设备送到才能调试传感器。', meet: false },
  { direction: '电子信息', key: 'task:sensor-debug', jd: '负责调试传感器并定位通信异常。', text: '传感器是学长调试的，我仅做记录。', meet: false },
  { direction: '电子信息', key: 'task:sensor-debug', jd: '负责调试传感器并定位通信异常。', text: '传感器标定的实际操作是维修师傅做的，我看了过程。', meet: false, verdict: '证据待核对', reasonIncludes: '无法确认你负责哪一步', candidate: '传感器标定' },
  { direction: '电子信息', key: 'task:sensor-debug', jd: '负责调试传感器并定位通信异常。', text: '独立调试传感器并验证读数。', meet: true, quote: '独立调试传感器' },
] as const;

assert.equal(fixedEvidenceCases.length, 63);
for (const [index, sample] of fixedEvidenceCases.entries()) {
  const job = { id: `fixed-evidence-${index}`, name: `${sample.direction}固定回归`, rawText: sample.jd };
  const rowId = `cap:${sample.key}`;
  const fromResume = analyzeJob({ job, resumeText: `实践经历\n${sample.text}` }).evaluation.results.find((row) => row.id === rowId);
  assert.equal(fromResume?.status === 'meet', sample.meet, `简历原文 ${sample.direction}：${sample.text}`);
  if (sample.meet) {
    assert.equal(fromResume?.verdict, '有经历支持', sample.text);
    assert.ok(fromResume?.profileValue.includes(sample.quote), `引用应包含支持片段：${sample.text}`);
    if ('exclude' in sample) assert.ok(!fromResume?.profileValue.includes(sample.exclude), `引用不应包含无关待办：${sample.text}`);
  } else {
    assert.notEqual(fromResume?.verdict, '有经历支持', `明确反例不得通过：${sample.text}`);
    if ('verdict' in sample) assert.equal(fromResume?.verdict, sample.verdict, sample.text);
  }
  if ('reasonIncludes' in sample) assert.ok(fromResume?.reason.includes(sample.reasonIncludes), `待核对原因应具体：${sample.text}`);
  if ('candidate' in sample) assert.ok(fromResume?.profileValue.includes(sample.candidate), `待核对应保留候选原句：${sample.text}`);
  const fromSupplement = analyzeJob({
    job,
    resumeText: '',
    supplements: { [rowId]: { kind: 'text', value: sample.text, updatedAt: '2026-11-29T00:00:00Z' } },
  }).evaluation.results.find((row) => row.id === rowId);
  assert.equal(fromSupplement?.evidenceSource, 'user', sample.text);
  assert.equal(fromSupplement?.status === 'meet', sample.meet, `行内补充 ${sample.direction}：${sample.text}`);
  if (sample.meet) {
    assert.equal(fromSupplement?.verdict, '有补充经历', sample.text);
    assert.ok(fromSupplement?.supplement?.value.includes(sample.quote), `补充引用应包含支持片段：${sample.text}`);
  } else {
    assert.notEqual(fromSupplement?.verdict, '有补充经历', `明确反例不得通过补充：${sample.text}`);
    if ('verdict' in sample) assert.equal(fromSupplement?.verdict, sample.verdict, sample.text);
  }
  if ('reasonIncludes' in sample) assert.ok(fromSupplement?.reason.includes(sample.reasonIncludes), `补充待核对原因应具体：${sample.text}`);
  if ('candidate' in sample) assert.ok(fromSupplement?.supplement?.value.includes(sample.candidate), `补充待核对应保留候选原句：${sample.text}`);
}

console.log('PASS: 多题与难度排序、已保存条目复用、精确绑定依据、补充隔离、草稿隔离、SQL 选择、任务证据正反例与无规则状态');
console.log('PASS: 四方向 63 条固定回归，简历原文与行内补充统一核验');
