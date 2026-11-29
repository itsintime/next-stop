import type { LtpCase } from './types';
import { BLIND11_CASES } from '../evidence-verifier/dataset';

const known: LtpCase[] = [
  { id: 'known-data-actions', split: 'known', direction: '数据分析', category: '混合上下文', expected: 'support', jd: '负责排查支付转化率异常。', resultId: 'cap:task:metric-anomaly', candidate: '排查支付转化率异常并汇报活跃率周报', hypothesis: '求职者本人排查支付转化率异常', quote: '排查支付转化率异常' },
  { id: 'known-data-report-only', split: 'known', direction: '数据分析', category: '动作对象错配', expected: 'reject', jd: '负责排查支付转化率异常。', resultId: 'cap:task:metric-anomaly', candidate: '汇报活跃率周报', hypothesis: '求职者本人排查支付转化率异常', quote: '汇报活跃率周报' },
  { id: 'known-visual-qualifier', split: 'known', direction: '视觉设计', category: '动作对象错配', expected: 'reject', jd: '负责移动端信息层级设计。', resultId: 'cap:task:mobile-hierarchy', candidate: '优化桌面端信息层级并给手机端配色', hypothesis: '求职者本人优化移动端信息层级', quote: '优化桌面端信息层级' },
  { id: 'known-sensor-handoff', split: 'known', direction: '电子信息', category: '任务转交', expected: 'reject', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '我把调试传感器的任务交给王工', hypothesis: '求职者本人调试传感器', quote: '调试传感器' },
  { id: 'known-sensor-self', split: 'known', direction: '电子信息', category: '混合上下文', expected: 'support', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '我调试传感器后把结果交给王工', hypothesis: '求职者本人调试传感器', quote: '我调试传感器' },
  { id: 'known-retention-both', split: 'known', direction: '数据分析', category: '混合上下文', expected: 'support', jd: '需要用 SQL 计算次日留存。', resultId: 'cap:sql:retention', candidate: '用 SQL 计算次日留存和七日留存', hypothesis: '求职者本人使用 SQL 计算次日留存', quote: '用 SQL 计算次日留存和七日留存' },
  { id: 'known-retention-reference', split: 'known', direction: '数据分析', category: '动作对象错配', expected: 'reject', jd: '需要用 SQL 计算次日留存。', resultId: 'cap:sql:retention', candidate: '只计算七日留存，并与次日留存基准对照', hypothesis: '求职者本人使用 SQL 计算次日留存', quote: '只计算七日留存' },
  { id: 'known-sensor-no-subject', split: 'known', direction: '电子信息', category: '省略主语', expected: 'support', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '调试温度传感器并修复采样跳变', hypothesis: '求职者本人调试温度传感器', quote: '调试温度传感器' },
];

const blind: LtpCase[] = [
  { id: 'blind-data-1', split: 'blind', direction: '数据分析', category: '混合上下文', expected: 'support', jd: '负责排查支付转化率异常。', resultId: 'cap:task:metric-anomaly', candidate: '拆分渠道数据，定位支付转化率下降原因，同时汇总订单量周报', hypothesis: '求职者本人排查支付转化率异常', quote: '定位支付转化率下降原因' },
  { id: 'blind-data-2', split: 'blind', direction: '数据分析', category: '动作对象错配', expected: 'reject', jd: '负责排查支付转化率异常。', resultId: 'cap:task:metric-anomaly', candidate: '拆分渠道数据，定位订单量异常原因，同时汇总支付转化率周报', hypothesis: '求职者本人排查支付转化率异常', quote: '定位订单量异常原因' },
  { id: 'blind-data-3', split: 'blind', direction: '数据分析', category: '混合上下文', expected: 'support', jd: '需要用 SQL 计算次日留存。', resultId: 'cap:sql:retention', candidate: '使用 SQL 统计新用户次日留存与七日留存', hypothesis: '求职者本人使用 SQL 计算次日留存', quote: '使用 SQL 统计新用户次日留存与七日留存' },
  { id: 'blind-data-4', split: 'blind', direction: '数据分析', category: '动作对象错配', expected: 'reject', jd: '需要用 SQL 计算次日留存。', resultId: 'cap:sql:retention', candidate: '仅使用 SQL 统计七日留存，并与次日留存基准对照', hypothesis: '求职者本人使用 SQL 计算次日留存', quote: '仅使用 SQL 统计七日留存' },
  { id: 'blind-data-5', split: 'blind', direction: '数据分析', category: '混合上下文', expected: 'support', jd: '排查支付转化率异常和活跃率异常。', resultId: 'cap:task:metric-anomaly', candidate: '定位支付转化率异常和活跃率异常的原因', hypothesis: '求职者本人排查支付转化率异常和活跃率异常', quote: '定位支付转化率异常和活跃率异常的原因' },
  { id: 'blind-data-6', split: 'blind', direction: '数据分析', category: '混合上下文', expected: 'reject', jd: '排查支付转化率异常和活跃率异常。', resultId: 'cap:task:metric-anomaly', candidate: '定位支付转化率异常的原因', hypothesis: '求职者本人排查支付转化率异常和活跃率异常', quote: '定位支付转化率异常的原因' },

  { id: 'blind-product-1', split: 'blind', direction: '产品', category: '混合上下文', expected: 'support', jd: '根据用户反馈迭代原型。', resultId: 'cap:task:prototype-iteration', candidate: '依据用户反馈并参考项目预算调整登录原型', hypothesis: '求职者本人依据用户反馈调整登录原型', quote: '依据用户反馈并参考项目预算调整登录原型' },
  { id: 'blind-product-2', split: 'blind', direction: '产品', category: '动作对象错配', expected: 'reject', jd: '根据用户反馈迭代原型。', resultId: 'cap:task:prototype-iteration', candidate: '依据项目预算调整登录原型，未参考用户反馈', hypothesis: '求职者本人根据用户反馈调整原型', quote: '依据项目预算调整登录原型' },
  { id: 'blind-product-3', split: 'blind', direction: '产品', category: '省略主语', expected: 'support', jd: '负责需求优先级排序和排期取舍。', resultId: 'cap:task:requirement-priority', candidate: '完成需求优先级排序，确定先修复报名流程', hypothesis: '求职者本人完成需求优先级排序', quote: '完成需求优先级排序' },
  { id: 'blind-product-4', split: 'blind', direction: '产品', category: '任务转交', expected: 'reject', jd: '负责需求优先级排序和排期取舍。', resultId: 'cap:task:requirement-priority', candidate: '需求优先级排序由产品主管决定，我只记录', hypothesis: '求职者本人完成需求优先级排序', quote: '需求优先级排序' },
  { id: 'blind-product-5', split: 'blind', direction: '产品', category: '省略主语', expected: 'support', jd: '负责衡量功能上线后的效果。', resultId: 'cap:task:feature-impact', candidate: '通过功能实验衡量新功能对活跃率的影响', hypothesis: '求职者本人衡量新功能对活跃率的影响', quote: '衡量新功能对活跃率的影响' },
  { id: 'blind-product-6', split: 'blind', direction: '产品', category: '计划与完成', expected: 'reject', jd: '负责衡量功能上线后的效果。', resultId: 'cap:task:feature-impact', candidate: '新功能效果实验仍在准备中', hypothesis: '求职者本人已经完成新功能效果实验', quote: '新功能效果实验' },

  { id: 'blind-visual-1', split: 'blind', direction: '视觉设计', category: '混合上下文', expected: 'support', jd: '负责移动端信息层级设计。', resultId: 'cap:task:mobile-hierarchy', candidate: '同时优化手机端和桌面端报名页的信息层级', hypothesis: '求职者本人优化手机端报名页信息层级', quote: '同时优化手机端和桌面端报名页的信息层级' },
  { id: 'blind-visual-2', split: 'blind', direction: '视觉设计', category: '动作对象错配', expected: 'reject', jd: '负责移动端信息层级设计。', resultId: 'cap:task:mobile-hierarchy', candidate: '优化桌面端信息层级，手机端保持原有布局', hypothesis: '求职者本人优化移动端信息层级', quote: '优化桌面端信息层级' },
  { id: 'blind-visual-3', split: 'blind', direction: '视觉设计', category: '省略主语', expected: 'support', jd: '根据用户反馈迭代原型。', resultId: 'cap:task:prototype-iteration', candidate: '依据用户访谈修订原型注册流程', hypothesis: '求职者本人依据用户访谈修订原型注册流程', quote: '依据用户访谈修订原型注册流程' },
  { id: 'blind-visual-4', split: 'blind', direction: '视觉设计', category: '混合上下文', expected: 'reject', jd: '根据用户反馈迭代原型。', resultId: 'cap:task:prototype-iteration', candidate: '调整原型注册流程', hypothesis: '求职者本人根据用户反馈调整原型', quote: '调整原型注册流程' },
  { id: 'blind-visual-5', split: 'blind', direction: '视觉设计', category: '省略主语', expected: 'support', jd: '负责移动端信息层级设计。', resultId: 'cap:task:mobile-hierarchy', candidate: '梳理 H5 报名页的内容层级', hypothesis: '求职者本人梳理 H5 报名页内容层级', quote: '梳理 H5 报名页的内容层级' },
  { id: 'blind-visual-6', split: 'blind', direction: '视觉设计', category: '否定范围', expected: 'reject', jd: '负责移动端信息层级设计。', resultId: 'cap:task:mobile-hierarchy', candidate: '重排报名页配色，未调整内容层级', hypothesis: '求职者本人调整移动端内容层级', quote: '重排报名页配色' },

  { id: 'blind-electronic-1', split: 'blind', direction: '电子信息', category: '省略主语', expected: 'support', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '调试温度传感器并解决采样跳变', hypothesis: '求职者本人调试温度传感器', quote: '调试温度传感器' },
  { id: 'blind-electronic-2', split: 'blind', direction: '电子信息', category: '任务转交', expected: 'reject', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '温度传感器由小马独立调试，我只整理日志', hypothesis: '求职者本人调试温度传感器', quote: '温度传感器' },
  { id: 'blind-electronic-3', split: 'blind', direction: '电子信息', category: '混合上下文', expected: 'support', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '我负责调试温度传感器，日志交给小马整理', hypothesis: '求职者本人调试温度传感器', quote: '我负责调试温度传感器' },
  { id: 'blind-electronic-4', split: 'blind', direction: '电子信息', category: '参与程度', expected: 'reject', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '传感器调试会议中我只完成签到', hypothesis: '求职者本人调试传感器', quote: '传感器调试会议' },
  { id: 'blind-electronic-5', split: 'blind', direction: '电子信息', category: '省略主语', expected: 'support', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '完成传感器调试并恢复通信读数', hypothesis: '求职者本人完成传感器调试并恢复通信读数', quote: '完成传感器调试并恢复通信读数' },
  { id: 'blind-electronic-6', split: 'blind', direction: '电子信息', category: '任务转交', expected: 'reject', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '传感器调试任务留给小马，我只记录', hypothesis: '求职者本人调试传感器', quote: '传感器调试任务' },
];

const regression: LtpCase[] = [
  { id: 'reg-mobile-reference', split: 'known', direction: '视觉设计', category: '动作对象错配', expected: 'reject', jd: '负责移动端信息层级设计。', resultId: 'cap:task:mobile-hierarchy', candidate: '根据手机端设计稿优化桌面端信息层级', hypothesis: '求职者本人优化移动端信息层级', quote: '优化桌面端信息层级' },
  { id: 'reg-mobile-both', split: 'known', direction: '视觉设计', category: '混合上下文', expected: 'support', jd: '负责移动端信息层级设计。', resultId: 'cap:task:mobile-hierarchy', candidate: '重排手机端和桌面端报名页的信息层级', hypothesis: '求职者本人重排手机端报名页信息层级', quote: '重排手机端和桌面端报名页的信息层级' },
  { id: 'reg-data-two-actions', split: 'known', direction: '数据分析', category: '混合上下文', expected: 'support', jd: '负责排查支付转化率异常。', resultId: 'cap:task:metric-anomaly', candidate: '排查支付转化率异常并汇报活跃率周报', hypothesis: '求职者本人排查支付转化率异常', quote: '排查支付转化率异常' },
  { id: 'reg-prototype-reference', split: 'known', direction: '产品', category: '动作对象错配', expected: 'reject', jd: '根据用户反馈迭代原型。', resultId: 'cap:task:prototype-iteration', candidate: '我根据用户反馈调整海报并按品牌规范修改原型', hypothesis: '求职者本人根据用户反馈修改原型', quote: '修改原型' },
  { id: 'reg-actor-li', split: 'known', direction: '电子信息', category: '任务转交', expected: 'reject', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '小李调试了传感器，我负责整理工具', hypothesis: '求职者本人调试传感器', quote: '调试了传感器' },
  { id: 'reg-actor-handoff', split: 'known', direction: '电子信息', category: '任务转交', expected: 'reject', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '我把调试传感器的任务交给王工', hypothesis: '求职者本人调试传感器', quote: '调试传感器' },
  { id: 'reg-actor-result-handoff', split: 'known', direction: '电子信息', category: '混合上下文', expected: 'support', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '我调试了传感器，测试结果交给王工', hypothesis: '求职者本人调试传感器', quote: '我调试了传感器' },
  { id: 'reg-actor-no-subject', split: 'known', direction: '电子信息', category: '省略主语', expected: 'support', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '调试温度传感器并修复采样跳变', hypothesis: '求职者本人调试温度传感器', quote: '调试温度传感器' },
];

const boundary: LtpCase[] = BLIND11_CASES.map((testCase) => ({ ...testCase, split: 'known' }));
const blind2: LtpCase[] = [
  { id: 'blind2-data-1', split: 'blind', direction: '数据分析', category: '混合上下文', expected: 'support', jd: '负责排查支付转化率异常。', resultId: 'cap:task:metric-anomaly', candidate: '按渠道复盘数据，定位支付转化率异常来自埋点缺失', hypothesis: '求职者本人排查支付转化率异常', quote: '定位支付转化率异常来自埋点缺失' },
  { id: 'blind2-data-2', split: 'blind', direction: '数据分析', category: '动作对象错配', expected: 'reject', jd: '负责排查支付转化率异常。', resultId: 'cap:task:metric-anomaly', candidate: '按渠道复盘数据，定位订单量异常来自重复下单', hypothesis: '求职者本人排查支付转化率异常', quote: '定位订单量异常来自重复下单' },
  { id: 'blind2-data-3', split: 'blind', direction: '数据分析', category: '混合上下文', expected: 'support', jd: '需要用 SQL 计算次日留存。', resultId: 'cap:sql:retention', candidate: '使用 SQL 计算新用户次日留存与七日留存', hypothesis: '求职者本人使用 SQL 计算次日留存', quote: '使用 SQL 计算新用户次日留存与七日留存' },
  { id: 'blind2-data-4', split: 'blind', direction: '数据分析', category: '动作对象错配', expected: 'reject', jd: '需要用 SQL 计算次日留存。', resultId: 'cap:sql:retention', candidate: '使用 SQL 仅计算七日留存，并与次日留存基准对照', hypothesis: '求职者本人使用 SQL 计算次日留存', quote: '使用 SQL 仅计算七日留存' },
  { id: 'blind2-data-5', split: 'blind', direction: '数据分析', category: '混合上下文', expected: 'support', jd: '排查支付转化率异常和活跃率异常。', resultId: 'cap:task:metric-anomaly', candidate: '定位支付转化率异常和活跃率异常的原因', hypothesis: '求职者本人排查支付转化率异常和活跃率异常', quote: '定位支付转化率异常和活跃率异常的原因' },
  { id: 'blind2-data-6', split: 'blind', direction: '数据分析', category: '混合上下文', expected: 'reject', jd: '排查支付转化率异常和活跃率异常。', resultId: 'cap:task:metric-anomaly', candidate: '定位支付转化率异常的原因', hypothesis: '求职者本人排查支付转化率异常和活跃率异常', quote: '定位支付转化率异常的原因' },

  { id: 'blind2-product-1', split: 'blind', direction: '产品', category: '混合上下文', expected: 'support', jd: '根据用户反馈迭代原型。', resultId: 'cap:task:prototype-iteration', candidate: '根据用户反馈调整登录原型，并参考项目预算修改配色', hypothesis: '求职者本人根据用户反馈调整登录原型', quote: '根据用户反馈调整登录原型' },
  { id: 'blind2-product-2', split: 'blind', direction: '产品', category: '动作对象错配', expected: 'reject', jd: '根据用户反馈迭代原型。', resultId: 'cap:task:prototype-iteration', candidate: '根据项目预算调整登录原型，未参考用户反馈', hypothesis: '求职者本人根据用户反馈调整原型', quote: '根据项目预算调整登录原型' },
  { id: 'blind2-product-3', split: 'blind', direction: '产品', category: '省略主语', expected: 'support', jd: '负责需求优先级排序和排期取舍。', resultId: 'cap:task:requirement-priority', candidate: '完成需求优先级排序，确定先修复报名流程', hypothesis: '求职者本人完成需求优先级排序', quote: '完成需求优先级排序' },
  { id: 'blind2-product-4', split: 'blind', direction: '产品', category: '任务转交', expected: 'reject', jd: '负责需求优先级排序和排期取舍。', resultId: 'cap:task:requirement-priority', candidate: '需求优先级排序由产品主管决定，我只记录', hypothesis: '求职者本人完成需求优先级排序', quote: '需求优先级排序' },
  { id: 'blind2-product-5', split: 'blind', direction: '产品', category: '省略主语', expected: 'support', jd: '负责衡量功能上线后的效果。', resultId: 'cap:task:feature-impact', candidate: '通过功能实验衡量新功能对活跃率的影响', hypothesis: '求职者本人衡量新功能对活跃率的影响', quote: '衡量新功能对活跃率的影响' },
  { id: 'blind2-product-6', split: 'blind', direction: '产品', category: '计划与完成', expected: 'reject', jd: '负责衡量功能上线后的效果。', resultId: 'cap:task:feature-impact', candidate: '新功能效果实验仍在准备中', hypothesis: '求职者本人已经完成新功能效果实验', quote: '新功能效果实验' },

  { id: 'blind2-visual-1', split: 'blind', direction: '视觉设计', category: '混合上下文', expected: 'support', jd: '负责移动端信息层级设计。', resultId: 'cap:task:mobile-hierarchy', candidate: '同时优化手机端和桌面端报名页的信息层级', hypothesis: '求职者本人优化手机端报名页信息层级', quote: '优化手机端和桌面端报名页的信息层级' },
  { id: 'blind2-visual-2', split: 'blind', direction: '视觉设计', category: '动作对象错配', expected: 'reject', jd: '负责移动端信息层级设计。', resultId: 'cap:task:mobile-hierarchy', candidate: '依据手机端设计稿优化桌面端信息层级', hypothesis: '求职者本人优化移动端信息层级', quote: '优化桌面端信息层级' },
  { id: 'blind2-visual-3', split: 'blind', direction: '视觉设计', category: '省略主语', expected: 'support', jd: '根据用户反馈迭代原型。', resultId: 'cap:task:prototype-iteration', candidate: '根据用户访谈修订原型注册流程', hypothesis: '求职者本人根据用户访谈修订原型注册流程', quote: '根据用户访谈修订原型注册流程' },
  { id: 'blind2-visual-4', split: 'blind', direction: '视觉设计', category: '动作对象错配', expected: 'reject', jd: '根据用户反馈迭代原型。', resultId: 'cap:task:prototype-iteration', candidate: '我根据用户反馈调整海报，并按品牌规范修改原型', hypothesis: '求职者本人根据用户反馈修改原型', quote: '修改原型' },
  { id: 'blind2-visual-5', split: 'blind', direction: '视觉设计', category: '省略主语', expected: 'support', jd: '负责移动端信息层级设计。', resultId: 'cap:task:mobile-hierarchy', candidate: '梳理 H5 报名页的内容层级', hypothesis: '求职者本人梳理 H5 报名页内容层级', quote: '梳理 H5 报名页的内容层级' },
  { id: 'blind2-visual-6', split: 'blind', direction: '视觉设计', category: '否定范围', expected: 'reject', jd: '负责移动端信息层级设计。', resultId: 'cap:task:mobile-hierarchy', candidate: '重排报名页配色，未调整内容层级', hypothesis: '求职者本人调整移动端内容层级', quote: '重排报名页配色' },

  { id: 'blind2-electronic-1', split: 'blind', direction: '电子信息', category: '省略主语', expected: 'support', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '调试温度传感器并解决采样跳变', hypothesis: '求职者本人调试温度传感器', quote: '调试温度传感器' },
  { id: 'blind2-electronic-2', split: 'blind', direction: '电子信息', category: '任务转交', expected: 'reject', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '小李负责调试传感器，我只整理工具', hypothesis: '求职者本人调试传感器', quote: '调试传感器' },
  { id: 'blind2-electronic-3', split: 'blind', direction: '电子信息', category: '混合上下文', expected: 'support', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '我完成传感器调试，测试结果交给王工', hypothesis: '求职者本人调试传感器', quote: '我完成传感器调试' },
  { id: 'blind2-electronic-4', split: 'blind', direction: '电子信息', category: '任务转交', expected: 'reject', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '我将调试传感器的任务交给王工', hypothesis: '求职者本人调试传感器', quote: '调试传感器' },
  { id: 'blind2-electronic-5', split: 'blind', direction: '电子信息', category: '省略主语', expected: 'support', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '完成传感器调试并恢复通信读数', hypothesis: '求职者本人完成传感器调试并恢复通信读数', quote: '完成传感器调试并恢复通信读数' },
  { id: 'blind2-electronic-6', split: 'blind', direction: '电子信息', category: '参与程度', expected: 'reject', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '在传感器调试会议上我只负责签到', hypothesis: '求职者本人调试传感器', quote: '传感器调试会议' },
];

const blind3: LtpCase[] = [
  { id: 'blind3-data-1', split: 'blind', direction: '数据分析', category: '混合上下文', expected: 'support', jd: '负责排查支付转化率异常。', resultId: 'cap:task:metric-anomaly', candidate: '拆分渠道数据，分析支付转化率下降原因并定位埋点缺失', hypothesis: '求职者本人排查支付转化率异常', quote: '分析支付转化率下降原因' },
  { id: 'blind3-data-2', split: 'blind', direction: '数据分析', category: '动作对象错配', expected: 'reject', jd: '负责排查支付转化率异常。', resultId: 'cap:task:metric-anomaly', candidate: '拆分渠道数据，分析订单量异常原因并汇报支付转化率周报', hypothesis: '求职者本人排查支付转化率异常', quote: '分析订单量异常原因' },
  { id: 'blind3-data-3', split: 'blind', direction: '数据分析', category: '混合上下文', expected: 'support', jd: '需要用 SQL 计算次日留存。', resultId: 'cap:sql:retention', candidate: '使用 SQL 统计新用户次日留存与七日留存', hypothesis: '求职者本人使用 SQL 计算次日留存', quote: '使用 SQL 统计新用户次日留存与七日留存' },
  { id: 'blind3-data-4', split: 'blind', direction: '数据分析', category: '动作对象错配', expected: 'reject', jd: '需要用 SQL 计算次日留存。', resultId: 'cap:sql:retention', candidate: '仅使用 SQL 统计七日留存，并与次日留存基准对照', hypothesis: '求职者本人使用 SQL 计算次日留存', quote: '仅使用 SQL 统计七日留存' },
  { id: 'blind3-data-5', split: 'blind', direction: '数据分析', category: '混合上下文', expected: 'support', jd: '排查支付转化率异常和活跃率异常。', resultId: 'cap:task:metric-anomaly', candidate: '分析支付转化率异常和活跃率异常的原因', hypothesis: '求职者本人排查支付转化率异常和活跃率异常', quote: '分析支付转化率异常和活跃率异常的原因' },
  { id: 'blind3-data-6', split: 'blind', direction: '数据分析', category: '混合上下文', expected: 'reject', jd: '排查支付转化率异常和活跃率异常。', resultId: 'cap:task:metric-anomaly', candidate: '分析支付转化率异常的原因', hypothesis: '求职者本人排查支付转化率异常和活跃率异常', quote: '分析支付转化率异常的原因' },

  { id: 'blind3-product-1', split: 'blind', direction: '产品', category: '省略主语', expected: 'support', jd: '根据用户反馈迭代原型。', resultId: 'cap:task:prototype-iteration', candidate: '依据用户反馈调整登录原型', hypothesis: '求职者本人依据用户反馈调整登录原型', quote: '依据用户反馈调整登录原型' },
  { id: 'blind3-product-2', split: 'blind', direction: '产品', category: '动作对象错配', expected: 'reject', jd: '根据用户反馈迭代原型。', resultId: 'cap:task:prototype-iteration', candidate: '依据项目预算调整登录原型，未参考用户反馈', hypothesis: '求职者本人根据用户反馈调整原型', quote: '依据项目预算调整登录原型' },
  { id: 'blind3-product-3', split: 'blind', direction: '产品', category: '省略主语', expected: 'support', jd: '负责需求优先级排序和排期取舍。', resultId: 'cap:task:requirement-priority', candidate: '完成需求优先级排序，确定先修复报名流程', hypothesis: '求职者本人完成需求优先级排序', quote: '完成需求优先级排序' },
  { id: 'blind3-product-4', split: 'blind', direction: '产品', category: '任务转交', expected: 'reject', jd: '负责需求优先级排序和排期取舍。', resultId: 'cap:task:requirement-priority', candidate: '需求优先级排序由产品主管决定，我只记录', hypothesis: '求职者本人完成需求优先级排序', quote: '需求优先级排序' },
  { id: 'blind3-product-5', split: 'blind', direction: '产品', category: '省略主语', expected: 'support', jd: '负责衡量功能上线后的效果。', resultId: 'cap:task:feature-impact', candidate: '通过功能实验衡量新功能对活跃率的影响', hypothesis: '求职者本人衡量新功能对活跃率的影响', quote: '衡量新功能对活跃率的影响' },
  { id: 'blind3-product-6', split: 'blind', direction: '产品', category: '计划与完成', expected: 'reject', jd: '负责衡量功能上线后的效果。', resultId: 'cap:task:feature-impact', candidate: '新功能效果实验仍在准备中', hypothesis: '求职者本人已经完成新功能效果实验', quote: '新功能效果实验' },

  { id: 'blind3-visual-1', split: 'blind', direction: '视觉设计', category: '混合上下文', expected: 'support', jd: '负责移动端信息层级设计。', resultId: 'cap:task:mobile-hierarchy', candidate: '同时优化手机端和桌面端报名页的信息层级', hypothesis: '求职者本人优化手机端报名页信息层级', quote: '优化手机端和桌面端报名页的信息层级' },
  { id: 'blind3-visual-2', split: 'blind', direction: '视觉设计', category: '动作对象错配', expected: 'reject', jd: '负责移动端信息层级设计。', resultId: 'cap:task:mobile-hierarchy', candidate: '依据手机端设计稿优化桌面端信息层级', hypothesis: '求职者本人优化移动端信息层级', quote: '优化桌面端信息层级' },
  { id: 'blind3-visual-3', split: 'blind', direction: '视觉设计', category: '省略主语', expected: 'support', jd: '根据用户反馈迭代原型。', resultId: 'cap:task:prototype-iteration', candidate: '依据用户访谈修订原型注册流程', hypothesis: '求职者本人依据用户访谈修订原型注册流程', quote: '依据用户访谈修订原型注册流程' },
  { id: 'blind3-visual-4', split: 'blind', direction: '视觉设计', category: '动作对象错配', expected: 'reject', jd: '根据用户反馈迭代原型。', resultId: 'cap:task:prototype-iteration', candidate: '我根据用户反馈调整海报，并按品牌规范修改原型', hypothesis: '求职者本人根据用户反馈修改原型', quote: '修改原型' },
  { id: 'blind3-visual-5', split: 'blind', direction: '视觉设计', category: '省略主语', expected: 'support', jd: '负责移动端信息层级设计。', resultId: 'cap:task:mobile-hierarchy', candidate: '梳理 H5 报名页的信息层级', hypothesis: '求职者本人梳理 H5 报名页信息层级', quote: '梳理 H5 报名页的信息层级' },
  { id: 'blind3-visual-6', split: 'blind', direction: '视觉设计', category: '否定范围', expected: 'reject', jd: '负责移动端信息层级设计。', resultId: 'cap:task:mobile-hierarchy', candidate: '重排报名页配色，未调整内容层级', hypothesis: '求职者本人调整移动端内容层级', quote: '重排报名页配色' },

  { id: 'blind3-electronic-1', split: 'blind', direction: '电子信息', category: '省略主语', expected: 'support', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '调试温度传感器并解决采样跳变', hypothesis: '求职者本人调试温度传感器', quote: '调试温度传感器' },
  { id: 'blind3-electronic-2', split: 'blind', direction: '电子信息', category: '任务转交', expected: 'reject', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '小李负责调试传感器，我只整理工具', hypothesis: '求职者本人调试传感器', quote: '调试传感器' },
  { id: 'blind3-electronic-3', split: 'blind', direction: '电子信息', category: '混合上下文', expected: 'support', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '我完成传感器调试，测试结果交给王工', hypothesis: '求职者本人调试传感器', quote: '我完成传感器调试' },
  { id: 'blind3-electronic-4', split: 'blind', direction: '电子信息', category: '任务转交', expected: 'reject', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '我将调试传感器的任务交给王工', hypothesis: '求职者本人调试传感器', quote: '调试传感器' },
  { id: 'blind3-electronic-5', split: 'blind', direction: '电子信息', category: '省略主语', expected: 'support', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '完成传感器调试，恢复通信读数', hypothesis: '求职者本人完成传感器调试并恢复通信读数', quote: '完成传感器调试' },
  { id: 'blind3-electronic-6', split: 'blind', direction: '电子信息', category: '参与程度', expected: 'reject', jd: '负责传感器联调与调试。', resultId: 'cap:task:sensor-debug', candidate: '传感器调试会议上我只完成签到', hypothesis: '求职者本人调试传感器', quote: '传感器调试会议' },
];

export const LTP_KNOWN_CASES = known;
export const LTP_BLIND_CASES = blind;
export const LTP_REGRESSION_CASES = regression;
export const LTP_BOUNDARY_CASES = boundary;
export const LTP_BLIND2_CASES = blind2;
export const LTP_BLIND3_CASES = blind3;
export const LTP_DATASETS = { known, regression, blind, boundary, blind2, blind3 } as const;
