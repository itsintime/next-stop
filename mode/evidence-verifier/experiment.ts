import type { LocalNliModel } from './nli';
import { buildPremise, evaluateRule, isCorrect } from './rule';
import { evaluateRuleFirst } from './scheme-c';
import type {
  CaseComparison,
  DirectionSummary,
  EvidenceCase,
  EvidenceDirection,
  ExperimentSummary,
  SchemeSummary,
} from './types';

export interface ReviewThresholds {
  entailment: number;
  margin: number;
}

export async function compareCase(
  testCase: EvidenceCase,
  model: LocalNliModel | null,
  thresholds: ReviewThresholds,
): Promise<CaseComparison> {
  const baseline = evaluateRule(testCase);
  const ruleFirst = await evaluateRuleFirst(testCase, null, thresholds);
  const ruleFirstModel = model ? await evaluateRuleFirst(testCase, model, thresholds) : ruleFirst;
  return {
    case: testCase,
    premise: buildPremise(testCase),
    baseline,
    ruleFirst,
    ruleFirstModel,
    baselineCorrect: isCorrect(testCase, baseline),
    ruleFirstCorrect: isCorrect(testCase, ruleFirst),
    ruleFirstModelCorrect: isCorrect(testCase, ruleFirstModel),
  };
}

function schemeSummary(
  results: CaseComparison[],
  scheme: 'baseline' | 'ruleFirst' | 'ruleFirstModel',
): SchemeSummary {
  const positives = results.filter(({ case: testCase }) => testCase.expected === 'support');
  const negatives = results.filter(({ case: testCase }) => testCase.expected === 'reject');
  const supported = (entry: CaseComparison) => scheme === 'baseline' ? entry.baseline.supported : scheme === 'ruleFirst' ? entry.ruleFirst.supported : entry.ruleFirstModel.supported;
  const correct = (entry: CaseComparison) => scheme === 'baseline' ? entry.baselineCorrect : scheme === 'ruleFirst' ? entry.ruleFirstCorrect : entry.ruleFirstModelCorrect;
  const verdict = (entry: CaseComparison) => scheme === 'baseline' ? entry.baseline.verdict : scheme === 'ruleFirst' ? entry.ruleFirst.verdict : entry.ruleFirstModel.verdict;
  return {
    supportedPositives: positives.filter(correct).length,
    rejectedNegatives: negatives.filter(correct).length,
    falsePositives: negatives.filter((entry) => supported(entry)).length,
    falseNegatives: positives.filter((entry) => !correct(entry)).length,
    pendingCount: results.filter((entry) => verdict(entry) === '证据待核对').length,
    excludedCount: scheme === 'baseline' ? 0 : results.filter((entry) => verdict(entry) === '无有效证据').length,
    modelCalls: scheme === 'baseline' || scheme === 'ruleFirst' ? 0 : results.reduce((total, entry) => total + entry.ruleFirstModel.modelCalls, 0),
  };
}

export function summarize(results: CaseComparison[]): {
  summary: ExperimentSummary;
  byDirection: Record<EvidenceDirection, DirectionSummary>;
} {
  const positives = results.filter(({ case: testCase }) => testCase.expected === 'support');
  const negatives = results.filter(({ case: testCase }) => testCase.expected === 'reject');
  const summary: ExperimentSummary = {
    total: results.length,
    positives: positives.length,
    negatives: negatives.length,
    baseline: schemeSummary(results, 'baseline'),
    ruleFirst: schemeSummary(results, 'ruleFirst'),
    ruleFirstModel: schemeSummary(results, 'ruleFirstModel'),
  };
  const directions: EvidenceDirection[] = ['数据分析', '产品', '视觉设计', '电子信息'];
  const byDirection = Object.fromEntries(directions.map((direction) => {
    const scoped = results.filter(({ case: testCase }) => testCase.direction === direction);
    const scopedPositives = scoped.filter(({ case: testCase }) => testCase.expected === 'support');
    const scopedNegatives = scoped.filter(({ case: testCase }) => testCase.expected === 'reject');
    return [direction, {
      positives: scopedPositives.length,
      negatives: scopedNegatives.length,
      baselineSupportedPositives: scopedPositives.filter((entry) => entry.baselineCorrect).length,
      baselineRejectedNegatives: scopedNegatives.filter((entry) => entry.baselineCorrect).length,
      ruleFirstSupportedPositives: scopedPositives.filter((entry) => entry.ruleFirstCorrect).length,
      ruleFirstRejectedNegatives: scopedNegatives.filter((entry) => entry.ruleFirstCorrect).length,
      ruleFirstModelSupportedPositives: scopedPositives.filter((entry) => entry.ruleFirstModelCorrect).length,
      ruleFirstModelRejectedNegatives: scopedNegatives.filter((entry) => entry.ruleFirstModelCorrect).length,
    } satisfies DirectionSummary];
  })) as Record<EvidenceDirection, DirectionSummary>;
  return { summary, byDirection };
}
