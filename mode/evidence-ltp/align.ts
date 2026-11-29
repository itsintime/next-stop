import type { TargetRequirement } from '../evidence-verifier/claim-facts';
import type { CandidateReview, RuleFirstDecision } from '../evidence-verifier/types';
import type { LtpAction, LtpAlignment, LtpParseResult } from './types';

export interface LtpCandidateReview {
  text: string;
  baselineDisposition: CandidateReview['disposition'];
  disposition: 'retained' | 'excluded' | 'needs-review';
  reasons: string[];
  alignment?: LtpAlignment;
  raw?: LtpParseResult['raw'];
}

export interface LtpDecision {
  supported: boolean;
  verdict: string;
  reason: string;
  evidenceText: string;
  candidates: LtpCandidateReview[];
  parseFailures: number;
}

function regexTest(pattern: RegExp, text: string): boolean {
  return new RegExp(pattern.source, pattern.flags.replace('g', '')).test(text);
}

function regexMatches(pattern: RegExp, text: string): string[] {
  return [...new Set(text.match(new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`)) ?? [])];
}

function objectText(action: LtpAction): string {
  return [action.action, ...action.arguments.filter((argument) => /^A\d/.test(argument.role)).map((argument) => argument.text)].join('');
}

function conditionText(action: LtpAction, target: TargetRequirement, conditionLabel: string): string {
  const objects = objectText(action);
  if (target.qualifier && (conditionLabel.includes(target.qualifierLabel ?? '移动端') || conditionLabel === '移动端')) return objects;
  const manner = action.arguments
    .filter((argument) => /^ARGM-(?:MNR|ADV|TMP|LOC)/.test(argument.role))
    .map((argument) => argument.text)
    .join(' ');
  return `${objects} ${manner}`;
}

export function alignAction(target: TargetRequirement, parsed: LtpParseResult | undefined): LtpAlignment {
  if (!parsed) return { matchedObjects: [], conditions: [], reason: '缺少 LTP 解析结果' };
  const candidates: LtpAlignment[] = [];
  for (const action of parsed.actions) {
    if (!regexTest(target.action, action.action)) continue;
    const objects = objectText(action);
    const matchedObjects = regexMatches(target.object, objects);
    if (matchedObjects.length === 0) continue;
    const conditions = (target.conditions ?? []).map((condition) => {
      const text = conditionText(action, target, condition.label);
      return {
        label: condition.label,
        status: regexTest(condition.pattern, text)
          ? 'met' as const
          : condition.conflict && regexTest(condition.conflict, text)
            ? 'conflict' as const
            : 'missing' as const,
      };
    });
    candidates.push({
      action,
      matchedObjects,
      conditions,
      reason: action.actor === 'other'
        ? 'LTP 语义角色表明目标动作由他人完成'
        : conditions.some((condition) => condition.status === 'conflict')
          ? 'LTP 当前动作的对象与必要条件冲突'
          : conditions.some((condition) => condition.status === 'missing')
            ? 'LTP 当前动作缺少必要条件'
            : 'LTP 语义角色、对象和条件对齐',
    });
  }
  candidates.sort((left, right) => {
    const score = (alignment: LtpAlignment) =>
      (alignment.action?.actor === 'other' ? -10 : 0) +
      alignment.matchedObjects.length * 2 +
      alignment.conditions.filter((condition) => condition.status === 'met').length -
      alignment.conditions.filter((condition) => condition.status !== 'met').length;
    return score(right) - score(left);
  });
  return candidates[0] ?? { matchedObjects: [], conditions: [], reason: 'LTP 未找到对象角色与目标动作对齐的候选' };
}

export function applyLtp(
  baseline: RuleFirstDecision,
  target: TargetRequirement,
  parsedByText: ReadonlyMap<string, LtpParseResult>,
): LtpDecision {
  const reviews: LtpCandidateReview[] = baseline.candidates.map((candidate) => {
    const parsed = parsedByText.get(candidate.text);
    if (candidate.disposition === 'excluded') {
      return { text: candidate.text, baselineDisposition: candidate.disposition, disposition: 'excluded', reasons: candidate.reasons, raw: parsed?.raw };
    }
    if (!parsed) {
      return { text: candidate.text, baselineDisposition: candidate.disposition, disposition: 'needs-review', reasons: ['LTP 解析失败或没有返回结果'] };
    }
    const alignment = alignAction(target, parsed);
    if (!alignment.action) {
      return { text: candidate.text, baselineDisposition: candidate.disposition, disposition: 'needs-review', reasons: [alignment.reason], alignment, raw: parsed.raw };
    }
    if (alignment.action.actor === 'other' || alignment.conditions.some((condition) => condition.status === 'conflict')) {
      return { text: candidate.text, baselineDisposition: candidate.disposition, disposition: 'excluded', reasons: [alignment.reason], alignment, raw: parsed.raw };
    }
    if (alignment.conditions.some((condition) => condition.status === 'missing')) {
      return { text: candidate.text, baselineDisposition: candidate.disposition, disposition: 'needs-review', reasons: [alignment.reason], alignment, raw: parsed.raw };
    }
    return { text: candidate.text, baselineDisposition: candidate.disposition, disposition: 'retained', reasons: [alignment.reason], alignment, raw: parsed.raw };
  });
  const retained = reviews.filter((entry) => entry.disposition === 'retained');
  const pending = reviews.filter((entry) => entry.disposition === 'needs-review');
  const coveredObjects = [...new Set(retained.flatMap((entry) => entry.alignment?.matchedObjects ?? []))];
  const missingObjects = (target.requiredObjects ?? []).filter((object) => !coveredObjects.includes(object));
  const supported = retained.length > 0 && missingObjects.length === 0;
  const evidenceText = (retained.length ? retained : pending).map((entry) => entry.text).join('\n');
  return {
    supported,
    verdict: supported ? '有经历支持' : retained.length > 0 || pending.length > 0 ? '证据待核对' : '无有效证据',
    reason: supported
      ? `LTP 保留 ${retained.length} 条角色对齐候选。`
      : retained.length > 0
        ? `LTP 仅覆盖${coveredObjects.join('、') || '部分对象'}，缺少${missingObjects.join('、') || '必要对象'}。`
        : pending.length > 0
          ? `LTP 待核对：${[...new Set(pending.flatMap((entry) => entry.reasons))].join('；')}`
          : 'LTP 未保留有效候选。',
    evidenceText,
    candidates: reviews,
    parseFailures: reviews.filter((entry) => entry.reasons.some((reason) => reason.includes('解析失败'))).length,
  };
}
