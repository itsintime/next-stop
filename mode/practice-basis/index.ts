import type { FitEvaluation, FitResult, Job, QuestionId } from '../../src/types';

export type PracticeRef =
  | { kind: 'sql'; id: QuestionId }
  | { kind: 'scenario'; id: string };

export interface PracticeBasis {
  practice: PracticeRef;
  jobId: string;
  resultId: string;
  itemId: string;
  label: string;
  jdQuote: string;
  evidence: {
    source: NonNullable<FitResult['evidenceSource']>;
    resumeText: string | null;
    supplement: FitResult['supplement'] | null;
  };
  verdict: string;
  reason: string;
}

/** Use an exact match-row ID, never the job-wide top recommendation. */
export function bindPracticeBasis(
  job: Job,
  evaluation: FitEvaluation,
  resultId: string,
  practice: PracticeRef,
): PracticeBasis | null {
  const row = evaluation.results.find(result => result.id === resultId);
  const item = row?.itemId ? job.items.find(entry => entry.id === row.itemId) : undefined;
  if (!row || !item) return null;
  if (practice.kind === 'sql' && row.questionId !== practice.id) return null;
  return {
    practice,
    jobId: job.id,
    resultId: row.id,
    itemId: item.id,
    label: row.label,
    jdQuote: row.quote || item.quote,
    evidence: {
      source: row.evidenceSource ?? 'none',
      resumeText: row.profileValue === '暂无简历证据' ? null : row.profileValue,
      supplement: row.supplement ?? null,
    },
    verdict: row.verdict,
    reason: row.reason,
  };
}
