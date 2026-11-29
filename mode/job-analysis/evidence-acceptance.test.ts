import assert from 'node:assert/strict';
import { analyzeJob } from './index';

const independentCases = [
  { direction: '数据分析', key: 'task:metric-anomaly', jd: '负责排查支付转化率异常。', text: '按渠道拆解支付转化率数据，定位下滑原因。', meet: true, quote: '定位下滑原因' },
  { direction: '数据分析', key: 'task:metric-system', jd: '负责搭建业务指标体系。', text: '搭建覆盖获客、激活和留存的指标体系。', meet: true, quote: '搭建覆盖获客、激活和留存的指标体系' },
  { direction: '数据分析', key: 'sql:dedupe', jd: '需要使用 SQL 对报名数据去重。', text: '使用 SQL 对活动报名记录去重。', meet: true, quote: '使用 SQL 对活动报名记录去重' },
  { direction: '数据分析', key: 'task:metric-anomaly', jd: '负责排查支付转化率异常。', text: '等数据仓库完成同步，才能分析转化率波动原因。', meet: false },
  { direction: '数据分析', key: 'task:metric-system', jd: '负责搭建业务指标体系。', text: '指标体系由外部顾问设计，我只整理文档。', meet: false },
  { direction: '数据分析', key: 'sql:join', jd: '必须使用 SQL 联表查询活动与报名数据。', text: 'SQL 多表关联查询没开始执行。', meet: false },

  { direction: '产品', key: 'task:requirement-priority', jd: '负责需求优先级排序和排期取舍。', text: '完成需求优先级排序，明确先做注册流程修复。', meet: true, quote: '完成需求优先级排序' },
  { direction: '产品', key: 'task:feature-impact', jd: '负责衡量功能上线后的效果。', text: '通过功能灰度实验评估新功能对留存的影响。', meet: true, quote: '评估新功能对留存的影响' },
  { direction: '产品', key: 'task:prototype-iteration', jd: '根据用户反馈迭代原型。', text: '根据用户反馈调整原型导航。', meet: true, quote: '调整原型导航' },
  { direction: '产品', key: 'task:requirement-priority', jd: '负责需求优先级排序和排期取舍。', text: '只有研发排期确认，才能确定需求优先级。', meet: false },
  { direction: '产品', key: 'task:feature-impact', jd: '负责衡量功能上线后的效果。', text: '功能效果衡量由研发主管完成，我只同步数据。', meet: false },
  { direction: '产品', key: 'task:prototype-iteration', jd: '根据用户反馈迭代原型。', text: '原型调整只是写进待办，没开始做。', meet: false },

  { direction: '视觉设计', key: 'task:mobile-hierarchy', jd: '负责移动端信息层级设计。', text: '优化手机端活动页的信息层级。', meet: true, quote: '优化手机端活动页的信息层级' },
  { direction: '视觉设计', key: 'task:prototype-iteration', jd: '根据用户反馈迭代原型。', text: '同组同学整理访谈记录，我据此修改原型。', meet: true, quote: '我据此修改原型' },
  { direction: '视觉设计', key: 'task:mobile-hierarchy', jd: '负责移动端信息层级设计。', text: '重排 H5 报名页的内容层级。', meet: true, quote: '重排 H5 报名页的内容层级' },
  { direction: '视觉设计', key: 'task:mobile-hierarchy', jd: '负责移动端信息层级设计。', text: '等用户测试完成，才能调整移动端信息层级。', meet: false },
  { direction: '视觉设计', key: 'task:prototype-iteration', jd: '根据用户反馈迭代原型。', text: '原型调整由外包设计师完成，我只记录。', meet: false },
  { direction: '视觉设计', key: 'task:prototype-iteration', jd: '根据用户反馈迭代原型。', text: '根据用户反馈修改原型是下一项工作。', meet: false },

  { direction: '电子信息', key: 'task:sensor-debug', jd: '负责传感器联调与调试。', text: '独立调试传感器并验证读数。', meet: true, quote: '独立调试传感器' },
  { direction: '电子信息', key: 'task:sensor-debug', jd: '负责传感器联调与调试。', text: '完成温湿度传感器标定。', meet: true, quote: '完成温湿度传感器标定' },
  { direction: '电子信息', key: 'task:sensor-debug', jd: '负责传感器联调与调试。', text: '同事负责接线，我排查传感器通信故障。', meet: true, quote: '我排查传感器通信故障' },
  { direction: '电子信息', key: 'task:sensor-debug', jd: '负责传感器联调与调试。', text: '等设备供电稳定，才能校准传感器。', meet: false },
  { direction: '电子信息', key: 'task:sensor-debug', jd: '负责传感器联调与调试。', text: '传感器调试由维修师傅完成，我只旁听。', meet: false },
  { direction: '电子信息', key: 'task:sensor-debug', jd: '负责传感器联调与调试。', text: '传感器连接仍在准备中，尚未实施。', meet: false },
] as const;

assert.equal(independentCases.length, 24);
const directions = ['数据分析', '产品', '视觉设计', '电子信息'] as const;
const failures: string[] = [];
const directionStats = new Map<string, { positive: number; positiveTotal: number; negative: number; negativeTotal: number }>(
  directions.map((direction) => [direction, { positive: 0, positiveTotal: 0, negative: 0, negativeTotal: 0 }]),
);
let supported = 0;
let rejectedNegatives = 0;

for (const [index, sample] of independentCases.entries()) {
  const stats = directionStats.get(sample.direction)!;
  const analysis = analyzeJob({
    job: { id: `independent-evidence-${index}`, name: `${sample.direction}独立验收`, rawText: sample.jd },
    resumeText: `实践经历\n${sample.text}`,
  });
  const row = analysis.evaluation.results.find((entry) => entry.id === `cap:${sample.key}`);
  if (sample.meet) {
    stats.positiveTotal += 1;
    if (row?.status === 'meet' && row.verdict === '有经历支持' && row.profileValue.includes(sample.quote)) {
      supported += 1;
      stats.positive += 1;
    } else {
      failures.push(`正例未通过 [${sample.direction}] ${sample.text} => ${row?.verdict ?? '缺少结果'}；引用：${row?.profileValue ?? '无'}`);
    }
  } else {
    stats.negativeTotal += 1;
    if (row?.status !== 'meet' && row?.verdict !== '有经历支持') {
      rejectedNegatives += 1;
      stats.negative += 1;
    } else {
      failures.push(`反例误通过 [${sample.direction}] ${sample.text} => ${row?.verdict ?? '缺少结果'}；引用：${row?.profileValue ?? '无'}`);
    }
  }
}

for (const direction of directions) {
  const stats = directionStats.get(direction)!;
  console.log(`独立验收 ${direction}：正例 ${stats.positive}/${stats.positiveTotal}，反例 ${stats.negative}/${stats.negativeTotal}`);
}
console.log(`独立验收汇总：正例支持 ${supported}/12，反例拒绝 ${rejectedNegatives}/12`);
for (const failure of failures) console.log(failure);

assert.equal(rejectedNegatives, 12, '12 条明确反例必须全部不误通过');
assert.ok(supported >= 10, '12 条明确正例至少 10 条判为支持并引用正确片段');
console.log('PASS: 独立四方向验收集 12 条反例全部拒绝，正例至少 10 条通过');
