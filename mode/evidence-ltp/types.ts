import type { EvidenceCategory, EvidenceDirection } from '../evidence-verifier/types';

export interface LtpCase {
  id: string;
  split: 'known' | 'blind';
  direction: EvidenceDirection;
  category: EvidenceCategory;
  expected: 'support' | 'reject';
  jd: string;
  resumeText?: string;
  resultId: string;
  candidate: string;
  hypothesis: string;
  quote: string;
  input?: 'resume' | 'supplement';
}

export interface LtpArgument {
  role: string;
  text: string;
  start: number;
  end: number;
}

export interface LtpAction {
  source: 'srl' | 'dep';
  predicate: string;
  action: string;
  tokenStart: number;
  tokenEnd: number;
  start: number;
  end: number;
  actor: 'self' | 'other' | 'unknown';
  arguments: LtpArgument[];
  embeddedInHandoff?: boolean;
  actorFromTemporalHost?: boolean;
}

export interface LtpToken {
  text: string;
  pos: string;
  start: number;
  end: number;
}

export interface LtpParseResult {
  text: string;
  tokens: LtpToken[];
  raw: {
    cws: string[];
    pos: string[];
    ner: unknown[];
    srl: { index: number; predicate: string; arguments: [string, string, number, number][] }[];
    dep: { head: number[]; label: string[] };
  };
  actions: LtpAction[];
}

export interface LtpBatchResult {
  model: {
    id: string;
    revision: string;
    ltp: string;
    torch: string;
    transformers: string;
    huggingfaceHub: string;
  };
  loadMs: number;
  parseMs: number;
  results: LtpParseResult[];
}

export interface LtpAlignment {
  action?: LtpAction;
  matchedObjects: string[];
  conditions: { label: string; status: 'met' | 'missing' | 'conflict' }[];
  reason: string;
}
