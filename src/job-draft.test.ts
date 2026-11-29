import assert from 'node:assert/strict';
import { createJobDraft, hasDraftContent, isDraftForJob } from './job-draft';
import type { Job } from './types';

const savedJob: Job = {
  id: 'job-saved',
  name: '原岗位',
  link: 'https://example.com/jd',
  rawText: '第一行\n第二行',
  extraction: 'ok',
  items: [],
};

const newDraft = createJobDraft({ ...savedJob, id: 'job-new', name: '', link: '', rawText: '' }, false);
assert.equal(hasDraftContent(newDraft.job), false);
assert.equal(newDraft.editing, false);
assert.equal(newDraft.job.id, 'job-new');

const editDraft = createJobDraft(savedJob, true);
assert.equal(hasDraftContent(editDraft.job), true);
assert.equal(editDraft.job.rawText, '第一行\n第二行');
assert.equal(isDraftForJob(editDraft, 'job-saved'), true);
assert.equal(isDraftForJob(editDraft, 'job-other'), false);
assert.equal(isDraftForJob(newDraft, 'job-new'), false);

editDraft.job.name = '修改后的草稿';
assert.equal(savedJob.name, '原岗位');
assert.equal(hasDraftContent({ name: '  ', link: '\n', rawText: '\t' }), false);
assert.equal(hasDraftContent({ name: '', link: '', rawText: '保留\n换行' }), true);

console.log('PASS: 岗位草稿内容判断、编辑绑定与快照隔离');
