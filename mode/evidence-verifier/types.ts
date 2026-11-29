export type EvidenceDirection = '数据分析' | '产品' | '视觉设计' | '电子信息';
export type DatasetSplit = 'regression' | 'shared' | 'debug' | 'heldout' | 'dev' | 'blind' | 'blind2' | 'blind3' | 'blind4' | 'blind5' | 'blind6' | 'blind7' | 'blind8' | 'blind9' | 'blind10' | 'blind11';
export type NliLabel = 'entailment' | 'neutral' | 'contradiction';
export type EvidenceCategory = '计划与完成' | '任务转交' | '动作对象错配' | '省略主语' | '混合上下文' | '否定范围' | '参与程度';

export interface EvidenceCase {
  id: string;
  split: DatasetSplit;
  direction: EvidenceDirection;
  category: EvidenceCategory;
  expected: 'support' | 'reject';
  jd: string;
  resumeText: string;
  resultId: string;
  candidate: string;
  contextBefore?: string;
  contextAfter?: string;
  hypothesis: string;
  quote: string;
  input?: 'resume' | 'supplement';
  actionHint?: string;
  objectHint?: string;
}

export interface RuleDecision {
  supported: boolean;
  status: string;
  verdict: string;
  reason: string;
  profileValue: string;
  evidenceText: string;
  itemId?: string;
  itemQuote?: string;
  itemValue?: string;
  itemQualifier?: string;
  capabilityKey?: string;
  capabilityLabel?: string;
  capabilityQuote?: string;
  taskKey?: string;
  sqlType?: string;
}

export interface NliScores {
  entailment: number;
  neutral: number;
  contradiction: number;
}

export interface NliDecision {
  label: NliLabel;
  scores: NliScores;
  entailmentThreshold: number;
  marginThreshold: number;
  accepted: boolean;
  reason: string;
  durationMs: number;
}

export interface ComparedDecision {
  rule: RuleDecision;
  reviewed?: NliDecision;
  supported: boolean;
  verdict: string;
  reason: string;
  evidenceText: string;
  durationMs: number;
}

export interface ClaimFacts {
  clause: string;
  start: number;
  end: number;
  actor: 'self' | 'other' | 'unspecified';
  role: 'independent' | 'owner' | 'participant' | 'assistant' | 'observer' | 'unspecified';
  action: string;
  object: string;
  matchedObjects: string[];
  qualifier: string;
  conditions: { label: string; status: 'met' | 'missing' | 'conflict' }[];
  completion: 'completed' | 'actual' | 'pending' | 'negated' | 'unclear';
}

export interface CandidateReview {
  text: string;
  contextBefore?: string;
  contextAfter?: string;
  claims: ClaimFacts[];
  rule: RuleDecision;
  disposition: 'retained' | 'excluded' | 'needs-review' | 'pending-by-model' | 'retained-by-model' | 'rejected-by-model';
  reasons: string[];
  reviewed?: NliDecision;
  reviewedClaims?: { claim: ClaimFacts; decision: NliDecision }[];
  durationMs: number;
}

export interface RuleFirstDecision {
  supported: boolean;
  verdict: string;
  reason: string;
  evidenceText: string;
  itemId?: string;
  itemQuote?: string;
  targetText?: string;
  targetSource?: string;
  targetReason?: string;
  coveredObjects?: string[];
  missingObjects?: string[];
  candidates: CandidateReview[];
  modelCalls: number;
  durationMs: number;
}

export interface CaseComparison {
  case: EvidenceCase;
  premise: string;
  baseline: RuleDecision;
  ruleFirst: RuleFirstDecision;
  ruleFirstModel: RuleFirstDecision;
  baselineCorrect: boolean;
  ruleFirstCorrect: boolean;
  ruleFirstModelCorrect: boolean;
}

export interface SchemeSummary {
  supportedPositives: number;
  rejectedNegatives: number;
  falsePositives: number;
  falseNegatives: number;
  pendingCount: number;
  excludedCount: number;
  modelCalls: number;
}

export interface ExperimentSummary {
  total: number;
  positives: number;
  negatives: number;
  baseline: SchemeSummary;
  ruleFirst: SchemeSummary;
  ruleFirstModel: SchemeSummary;
}

export interface DirectionSummary {
  positives: number;
  negatives: number;
  baselineSupportedPositives: number;
  baselineRejectedNegatives: number;
  ruleFirstSupportedPositives: number;
  ruleFirstRejectedNegatives: number;
  ruleFirstModelSupportedPositives: number;
  ruleFirstModelRejectedNegatives: number;
}

export interface ExperimentReport {
  createdAt: string;
  dataset: DatasetSplit;
  datasetFingerprint: string;
  config: {
    modelId: string;
    modelRevision: string;
    dtype: string;
    transformersJsVersion: string;
    entailmentThreshold: number;
    marginThreshold: number;
    maxLength: number;
    device: string;
    input: 'resume' | 'supplement';
    labelMapping: Record<string, NliLabel>;
  };
  timing: {
    modelLoadMs: number;
    ruleMs: number;
    modelMs: number;
    totalMs: number;
  };
  summary: ExperimentSummary;
  byDirection: Record<EvidenceDirection, DirectionSummary>;
  results: CaseComparison[];
}
