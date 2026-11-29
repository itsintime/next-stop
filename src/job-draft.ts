import type { Job } from './types';

export interface JobDraft {
  key: string;
  job: Job;
  editing: boolean;
}

export function hasDraftContent(job: Pick<Job, 'name' | 'link' | 'rawText'>): boolean {
  return Boolean(job.name.trim() || job.link?.trim() || job.rawText.trim());
}

export function createJobDraft(job: Job, editing: boolean): JobDraft {
  return {
    key: `${editing ? 'edit' : 'new'}-${job.id}`,
    editing,
    job: {
      ...job,
      items: job.items.map((item) => ({ ...item })),
    },
  };
}

export function isDraftForJob(draft: JobDraft | null, jobId: string): boolean {
  return Boolean(draft?.editing && draft.job.id === jobId);
}
