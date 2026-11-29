import { extractItems, type ExtractOptions } from '../../src/extract/extract';
import { evaluateJob } from '../../src/fit';
import { recommendForJob } from '../../src/recommend';
import type { Job, Profile, Scenario } from '../../src/types';
import { getEvidenceAdvice } from '../match-session/evidence-advice';
import { publishedTaskEvidenceInputs, SCENARIO_BANK } from '../practice-bank';
import { createPracticeCatalog, type PracticeDifficulty } from '../practice-catalog';
import { bindPracticeBasis, type PracticeBasis } from '../practice-basis';
import { compileTaskEvidence, matchResume, type TaskEvidenceInput } from '../resume-match';
import type { SupplementMap } from '../resume-supplement';

const emptyProfile: Profile = { graduation: '', days: '', duration: '', sql: { basic: '', dedupe: '', join: '' } };
const PUBLISHED_TASK_EVIDENCE = compileTaskEvidence(publishedTaskEvidenceInputs());

export interface AnalysisBank {
  /** Full scenario list for this run. Append non-withdrawn drafts to SCENARIO_BANK for trial mode. */
  scenarios?: readonly Scenario[];
  extraTaskPatterns?: ExtractOptions['extraTaskPatterns'];
  /** Draft evidence rules; published rules win on duplicate task keys. */
  taskEvidence?: readonly TaskEvidenceInput[];
}

export type JobInput = Pick<Job, 'id' | 'name' | 'rawText' | 'link' | 'isSample'>;

export function prepareAnalysisJob(input: JobInput, bank: AnalysisBank = {}): Job {
  try {
    return { ...input, items: extractItems(input.rawText, { extraTaskPatterns: bank.extraTaskPatterns }), extraction: 'ok' };
  } catch {
    return { ...input, items: [], extraction: 'failed', extractionError: '提取失败，请核对岗位描述后重试。' };
  }
}

export interface JobAnalysisInput {
  /** A saved Job keeps its item IDs and manual corrections. Use raw input for a fresh trial. */
  job: Job | JobInput;
  resumeText: string;
  supplements?: SupplementMap;
  bank?: AnalysisBank;
  preferredDifficulty?: PracticeDifficulty;
}

export interface BoundPractice {
  basis: PracticeBasis;
  scenario?: Scenario;
}

/** No storage or UI side effects: caller supplies confirmed text and scoped supplements. */
export function analyzeJob(input: JobAnalysisInput) {
  const job = 'items' in input.job ? input.job : prepareAnalysisJob(input.job, input.bank);
  const taskEvidence = input.bank?.taskEvidence?.length
    ? compileTaskEvidence([...publishedTaskEvidenceInputs(), ...input.bank.taskEvidence])
    : PUBLISHED_TASK_EVIDENCE;
  const matched = matchResume(job, evaluateJob(job, emptyProfile), input.resumeText, input.supplements ?? {}, {
    taskEvidence,
  });
  const evaluation = {
    ...matched,
    evidenceAdvice: input.resumeText.trim() ? getEvidenceAdvice(job, matched) : undefined,
  };
  const catalog = createPracticeCatalog(input.bank?.scenarios ?? SCENARIO_BANK);
  const scenariosFor = (key: string, label: string) => catalog.forCapability(key, label, input.preferredDifficulty);
  const recommendation = recommendForJob(job, emptyProfile, evaluation, {
    scenarioResolver: (key, label) => scenariosFor(key, label)[0] ?? null,
  });
  const capabilities = new Map(evaluation.capabilities.map(capability => [`cap:${capability.key}`, capability]));
  const practiceByResult = new Map<string, readonly BoundPractice[]>();
  for (const row of evaluation.results) {
    const choices: BoundPractice[] = [];
    const capability = capabilities.get(row.id);
    if (capability) {
      for (const scenario of scenariosFor(capability.key, capability.label)) {
        const basis = bindPracticeBasis(job, evaluation, row.id, { kind: 'scenario', id: scenario.id });
        if (basis) choices.push({ basis, scenario });
      }
    }
    if (row.questionId && row.exercise?.state === 'linked') {
      const basis = bindPracticeBasis(job, evaluation, row.id, { kind: 'sql', id: row.questionId });
      if (basis) choices.push({ basis });
    }
    if (choices.length) practiceByResult.set(row.id, choices);
  }

  const selections = [...practiceByResult.values()].flat().filter(({ basis }) => {
    if (basis.itemId !== recommendation.itemId) return false;
    return basis.practice.kind === 'scenario'
      ? basis.practice.id === recommendation.scenarioId
      : basis.practice.id === recommendation.questionId;
  });
  // Missing or ambiguous basis means no launch target, never another row's evidence.
  const primaryPractice = selections.length === 1 ? selections[0] : null;
  return { job, evaluation, recommendation, primaryPractice, practiceByResult };
}

export type JobAnalysis = ReturnType<typeof analyzeJob>;

/** Resolve only an offered question on the selected row. */
export function practiceForSelection(
  analysis: JobAnalysis,
  resultId: string,
  practice: PracticeBasis['practice'],
): BoundPractice | null {
  return analysis.practiceByResult.get(resultId)?.find(({ basis }) =>
    basis.practice.kind === practice.kind && basis.practice.id === practice.id,
  ) ?? null;
}
