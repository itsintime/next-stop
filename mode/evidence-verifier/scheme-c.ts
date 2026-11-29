import { claimHypothesis, deriveTarget, extractClaims, resolveTarget, type TargetRequirement } from './claim-facts';
import type { LocalNliModel } from './nli';
import { buildPremise, evaluateRuleText } from './rule';
import type { ReviewThresholds } from './experiment';
import type {
  CandidateReview,
  ClaimFacts,
  EvidenceCase,
  NliDecision,
  RuleFirstDecision,
} from './types';

interface CandidateText {
  text: string;
  contextBefore?: string;
  contextAfter?: string;
  claims: ClaimFacts[];
}

function cleanCandidate(text: string): string {
  return text
    .replace(/^(?:教育(?:经历|背景)|学历|专业技能|技能(?:特长|证书)?|技术栈|项目(?:经历|经验)|实习(?:经历|经验)|工作经历|实践经历|在校经历|校园经历|个人(?:信息|简介|总结)|基本信息|自我评价|求职意向)\s*[:：]?\s*/u, '')
    .trim();
}

function extractCandidates(testCase: EvidenceCase, target: TargetRequirement): CandidateText[] {
  const source = testCase.input === 'supplement'
    ? [testCase.contextBefore, testCase.candidate, testCase.contextAfter].filter(Boolean).join('\n')
    : testCase.resumeText;
  const sentences = source.split(/[\n。；;]+/).map(cleanCandidate).filter(Boolean);
  const output: CandidateText[] = [];
  for (const [sentenceIndex, sentence] of sentences.entries()) {
    const claims = extractClaims(sentence, target);
    const clauses = [...new Set(claims.map((claim) => claim.clause))];
    for (const clause of clauses) {
      output.push({
        text: clause,
        contextBefore: sentences[sentenceIndex - 1],
        contextAfter: sentences[sentenceIndex + 1],
        claims: claims.filter((claim) => claim.clause === clause),
      });
    }
  }
  return output;
}

function exclusionReasons(claim: ClaimFacts, target: ReturnType<typeof deriveTarget>): string[] {
  const reasons: string[] = [];
  if (claim.completion === 'pending') reasons.push('明确计划、条件或尚未完成');
  if (claim.completion === 'negated') reasons.push('明确否定目标动作');
  if (claim.actor === 'other') reasons.push('目标动作由他人完成');
  if (!claim.object) reasons.push('目标动作缺少岗位要求的对象');
  for (const condition of claim.conditions) {
    if (condition.status === 'conflict') reasons.push(`必要条件冲突：${condition.label}`);
  }
  return reasons;
}

function ambiguityReasons(claim: ClaimFacts): string[] {
  const reasons: string[] = [];
  for (const condition of claim.conditions) {
    if (condition.status === 'missing') reasons.push(`缺少必要条件：${condition.label}`);
  }
  if (claim.role === 'participant') reasons.push('仅说明参与，需核对实际职责');
  if (claim.role === 'assistant') reasons.push('仅说明协助或负责辅助步骤');
  if (claim.role === 'observer') reasons.push('仅说明旁观、展示或记录');
  return reasons;
}

async function reviewCandidate(
  testCase: EvidenceCase,
  candidate: CandidateText,
  target: TargetRequirement,
  model: LocalNliModel | null,
  thresholds: ReviewThresholds,
): Promise<CandidateReview> {
  const started = performance.now();
  const rule = evaluateRuleText(testCase.jd, testCase.resultId, candidate.text, testCase.input ?? 'resume');
  const viable = candidate.claims.filter((claim) => exclusionReasons(claim, target).length === 0);
  const excluded = candidate.claims.filter((claim) => exclusionReasons(claim, target).length > 0);
  if (viable.length === 0) {
    return {
      ...candidate,
      rule,
      disposition: 'excluded',
      reasons: [...new Set(excluded.flatMap((claim) => exclusionReasons(claim, target)))],
      durationMs: performance.now() - started,
    };
  }

  const ambiguous = viable.filter((claim) => ambiguityReasons(claim).length > 0);
  const clear = viable.filter((claim) => ambiguityReasons(claim).length === 0);
  if (candidate.claims.some((claim) => claim.completion === 'negated') && clear.length === 0) {
    return {
      ...candidate,
      rule,
      disposition: 'excluded',
      reasons: [...new Set([...excluded.flatMap((claim) => exclusionReasons(claim, target)), '明确否定目标动作'])],
      durationMs: performance.now() - started,
    };
  }
  if (clear.length > 0) {
    return { ...candidate, rule, disposition: 'retained', reasons: ['目标动作、对象和完成状态明确'], durationMs: performance.now() - started };
  }
  if (!model) {
    return { ...candidate, rule, disposition: 'needs-review', reasons: [...new Set(ambiguous.flatMap(ambiguityReasons))], durationMs: performance.now() - started };
  }

  const reviewedClaims: { claim: ClaimFacts; decision: NliDecision }[] = [];
  for (const claim of ambiguous) {
    const prediction = await model.predict(
      buildPremise({
        ...testCase,
        candidate: claim.clause,
        contextBefore: claim.actor === 'unspecified' ? candidate.contextBefore : undefined,
        contextAfter: candidate.contextAfter,
      }),
      claimHypothesis(target, claim),
    );
    const margin = prediction.scores.entailment - Math.max(prediction.scores.neutral, prediction.scores.contradiction);
    const accepted = prediction.label === 'entailment' &&
      prediction.scores.entailment >= thresholds.entailment &&
      margin >= thresholds.margin;
    reviewedClaims.push({
      claim,
      decision: {
        ...prediction,
        entailmentThreshold: thresholds.entailment,
        marginThreshold: thresholds.margin,
        accepted,
        reason: accepted
          ? '模型支持与原文职责范围一致的陈述。'
          : prediction.label === 'contradiction'
            ? '模型认为原文与陈述冲突。'
            : prediction.label === 'neutral'
              ? '模型认为原文不足以支持该陈述。'
              : '模型支持但置信度或标签间隔不足。',
      },
    });
  }
  const accepted = reviewedClaims.some(({ decision }) => decision.accepted);
  const allContradiction = reviewedClaims.every(({ decision }) => decision.label === 'contradiction');
  return {
    ...candidate,
    rule,
    disposition: accepted ? 'retained-by-model' : allContradiction ? 'rejected-by-model' : 'pending-by-model',
    reasons: [...new Set(ambiguous.flatMap(ambiguityReasons))],
    reviewed: reviewedClaims[0]?.decision,
    reviewedClaims,
    durationMs: performance.now() - started,
  };
}

export async function evaluateRuleFirst(
  testCase: EvidenceCase,
  model: LocalNliModel | null,
  thresholds: ReviewThresholds,
): Promise<RuleFirstDecision> {
  const started = performance.now();
  const source = testCase.input === 'supplement'
    ? [testCase.contextBefore, testCase.candidate, testCase.contextAfter].filter(Boolean).join('\n')
    : testCase.resumeText;
  const baseRule = evaluateRuleText(testCase.jd, testCase.resultId, source, testCase.input ?? 'resume');
  const resolved = resolveTarget(baseRule);
  if (!resolved.target) {
    return {
      supported: false,
      verdict: '证据待核对',
      reason: `目标识别失败：${resolved.reason ?? '原因未知'}`,
      evidenceText: baseRule.evidenceText,
      itemId: baseRule.itemId,
      itemQuote: baseRule.itemQuote,
      targetText: '',
      targetSource: resolved.source,
      targetReason: resolved.reason,
      candidates: [],
      modelCalls: 0,
      durationMs: performance.now() - started,
    };
  }
  const targetText = resolved.text;
  const target = resolved.target;
  const candidates = extractCandidates(testCase, target);
  const reviews: CandidateReview[] = [];
  for (const candidate of candidates) reviews.push(await reviewCandidate(testCase, candidate, target, model, thresholds));
  const retained = reviews.filter((entry) => entry.disposition === 'retained' || entry.disposition === 'retained-by-model');
  const pending = reviews.filter((entry) => entry.disposition === 'needs-review' || entry.disposition === 'pending-by-model');
  const coveredObjects = [...new Set(retained.flatMap((entry) => entry.claims.flatMap((claim) => claim.matchedObjects)))];
  const missingObjects = (target.requiredObjects ?? []).filter((object) => !coveredObjects.includes(object));
  const evidenceText = (retained.length ? retained : pending).map((entry) => entry.text).join('\n');
  const supported = retained.length > 0 && missingObjects.length === 0;
  const verdict = supported ? '有经历支持' : retained.length > 0 || pending.length > 0 ? '证据待核对' : '无有效证据';
  const reason = supported
    ? `保留 ${retained.length} 条有效候选；${reviews.length - retained.length} 条被排除或待核对。`
    : retained.length > 0
      ? `仅覆盖${coveredObjects.join('、') || '部分对象'}，缺少${missingObjects.join('、') || '必要对象'}。`
      : pending.length > 0
        ? `待核对：${[...new Set(pending.flatMap((entry) => entry.reasons))].join('；')}`
        : '没有找到有效候选，或所有候选均被明确排除。';
  return {
    supported,
    verdict,
    reason,
    evidenceText,
    itemId: baseRule.itemId,
    itemQuote: baseRule.itemQuote,
    targetText,
    targetSource: resolved.source,
    coveredObjects,
    missingObjects,
    candidates: reviews,
    modelCalls: reviews.reduce((total, entry) => total + (entry.reviewedClaims?.length ?? (entry.reviewed ? 1 : 0)), 0),
    durationMs: performance.now() - started,
  };
}
