import { analyzeJob } from '../job-analysis';
import type { EvidenceCase, RuleDecision } from './types';

export function buildPremise(testCase: EvidenceCase): string {
  const context = [testCase.contextBefore, testCase.candidate, testCase.contextAfter]
    .filter((part): part is string => Boolean(part))
    .join('\n');
  return `以下内容摘自求职者简历：\n${context}`;
}

export function evaluateRuleText(
  jd: string,
  resultId: string,
  text: string,
  input: 'resume' | 'supplement' = 'resume',
): RuleDecision {
  const job = { id: 'nli-rule-candidate', name: 'NLI 规则候选', rawText: jd };
  const analysis = analyzeJob(input === 'supplement'
    ? {
        job,
        resumeText: '',
        supplements: { [resultId]: { kind: 'text', value: text, updatedAt: '2026-11-29T00:00:00Z' } },
      }
    : { job, resumeText: text });
  const row = analysis.evaluation.results.find((entry) => entry.id === resultId);
  const item = row?.itemId ? analysis.job.items.find((entry) => entry.id === row.itemId) : undefined;
  const capability = analysis.evaluation.capabilities.find((entry) => `cap:${entry.key}` === resultId);
  const evidenceText = row?.evidenceSource === 'user'
    ? row.supplement?.value ?? row.profileValue
    : row?.profileValue ?? '暂无简历证据';
  return {
    supported: row?.status === 'meet',
    status: row?.status ?? 'missing',
    verdict: row?.verdict ?? '缺少结果',
    reason: row?.reason ?? '没有找到对应结果。',
    profileValue: row?.profileValue ?? '暂无简历证据',
    evidenceText,
    itemId: item?.id,
    itemQuote: item?.quote,
    itemValue: item?.value,
    itemQualifier: item?.qualifier,
    capabilityKey: capability?.key,
    capabilityLabel: capability?.label,
    capabilityQuote: capability?.quote,
    taskKey: item?.taskKey,
    sqlType: item?.sqlType,
  };
}

export function evaluateRule(testCase: EvidenceCase): RuleDecision {
  const input = testCase.input ?? 'resume';
  const text = input === 'supplement'
    ? [testCase.contextBefore, testCase.candidate, testCase.contextAfter].filter(Boolean).join('\n')
    : testCase.resumeText;
  return evaluateRuleText(testCase.jd, testCase.resultId, text, input);
}

export function isCorrect(testCase: EvidenceCase, decision: { supported: boolean; evidenceText?: string; profileValue?: string }): boolean {
  const evidenceText = decision.evidenceText ?? decision.profileValue ?? '';
  return testCase.expected === 'support'
    ? decision.supported && evidenceText.includes(testCase.quote)
    : !decision.supported;
}
