import assert from 'node:assert/strict';
import { analyzeJob } from '../../mode/job-analysis';
import { createDemoJob, createSampleJobs, DEMO_RESUME_TEXT } from './samples';

const demo = createDemoJob();
const sample = createSampleJobs()[0];
assert.notEqual(demo.id, sample.id);
assert.equal(demo.isSample, true);
assert.equal(sample.id, 'sample-a');

const analysis = analyzeJob({
  job: demo,
  resumeText: DEMO_RESUME_TEXT,
});
const sql = analysis.evaluation.results.find((row) => row.id === 'cap:sql:dedupe');
const days = analysis.evaluation.results.find((row) => row.label === '每周到岗');
assert.equal(sql?.status, 'meet');
assert.match(sql?.profileValue ?? '', /分组去重/);
assert.equal(days?.status, 'unknown');
assert.ok((analysis.practiceByResult.get('cap:sql:dedupe') ?? []).length > 0);

console.log('PASS: 完整示例包含简历证据、到岗缺项和相关练习，且不修改原示例岗位');
