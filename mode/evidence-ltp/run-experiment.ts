import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { evaluateRuleFirst } from '../evidence-verifier/scheme-c';
import { evaluateRuleText } from '../evidence-verifier/rule';
import { resolveTarget } from '../evidence-verifier/claim-facts';
import { applyLtp, type LtpDecision } from './align';
import { applyLtp as applyLtpBefore } from './align-before';
import { LTP_DATASETS } from './dataset';
import { parseWithLtp } from './parser';
import type { LtpBatchResult, LtpCase, LtpParseResult } from './types';

interface Options {
  dataset: 'known' | 'regression' | 'blind' | 'boundary' | 'blind2' | 'blind3';
  input: 'resume' | 'supplement';
  output: string;
  python?: string;
  offline: boolean;
}

function parseArgs(args: string[]): Options {
  const options: Options = { dataset: 'known', input: 'resume', output: '', offline: true };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    const next = () => args[++index] ?? (() => { throw new Error(`${arg} 缺少参数`); })();
    if (arg === '--dataset') options.dataset = next() as Options['dataset'];
    else if (arg === '--input') options.input = next() as Options['input'];
    else if (arg === '--output') options.output = next();
    else if (arg === '--python') options.python = next();
    else if (arg === '--online') options.offline = false;
    else throw new Error(`未知参数：${arg}`);
  }
  if (!['known', 'regression', 'blind', 'boundary', 'blind2', 'blind3'].includes(options.dataset)) throw new Error('--dataset 必须是 known、regression、blind、boundary、blind2 或 blind3');
  if (!['resume', 'supplement'].includes(options.input)) throw new Error('--input 只能是 resume 或 supplement');
  options.output ||= `mode/evidence-ltp/results/${options.dataset}${options.input === 'supplement' ? '-supplement' : ''}.json`;
  return options;
}

function sourceText(testCase: LtpCase): string {
  return testCase.input === 'supplement' ? testCase.candidate : testCase.resumeText ?? `实践经历\n${testCase.candidate}`;
}

function contextualMap(results: LtpParseResult[], cases: LtpCase[], baselines: Awaited<ReturnType<typeof evaluateRuleFirst>>[]) {
  const map = new Map(results.map((parsed) => [parsed.text, parsed]));
  for (const [index, testCase] of cases.entries()) {
    const full = map.get(testCase.candidate);
    if (!full) continue;
    for (const candidate of baselines[index].candidates) {
      if (map.has(candidate.text)) continue;
      const start = full.text.indexOf(candidate.text);
      if (start < 0) continue;
      map.set(candidate.text, {
        ...full,
        text: candidate.text,
        actions: full.actions.filter((action) => action.start >= start && action.end <= start + candidate.text.length),
      });
    }
  }
  return map;
}

function correct(testCase: LtpCase, decision: { supported: boolean; evidenceText: string }): boolean {
  return testCase.expected === 'support'
    ? decision.supported && decision.evidenceText.includes(testCase.quote)
    : !decision.supported;
}

function diagnosis(testCase: LtpCase, before: LtpDecision, after: LtpDecision, parsed: LtpParseResult | undefined): string {
  if (before.supported === after.supported && before.verdict === after.verdict) return '无差异';
  if (!parsed) return '解析失败';
  if (parsed.actions.length === 0) return '句法分析未产出动作';
  if (testCase.expected === 'support' && !after.supported && before.supported) return '角色映射导致正例丢失';
  if (testCase.expected === 'reject' && before.supported && !after.supported) return '角色映射修复负例误认';
  if (testCase.expected === 'support' && !before.supported && after.supported) return '角色映射找回正例';
  return '最终证据判定差异';
}

async function main(): Promise<number> {
  const options = parseArgs(process.argv.slice(2));
  const baseCases = LTP_DATASETS[options.dataset];
  const cases: LtpCase[] = baseCases.map((testCase) => ({ ...testCase, input: options.input }));
  const baselines = await Promise.all(cases.map((testCase) => evaluateRuleFirst({ ...testCase, split: 'dev', resumeText: sourceText(testCase) }, null, { entailment: 0.55, margin: 0.1 })));
  const texts = [...new Set(cases.flatMap((testCase, index) => [testCase.candidate, ...baselines[index].candidates.map((candidate) => candidate.text)]).filter(Boolean))];
  const beforeBatch: LtpBatchResult = await parseWithLtp(texts, { python: options.python, offline: options.offline, script: resolve('mode/evidence-ltp/ltp_parser_before.py') });
  const batch: LtpBatchResult = await parseWithLtp(texts, { python: options.python, offline: options.offline });
  const beforeParsedByText = contextualMap(beforeBatch.results, cases, baselines);
  const parsedByText = contextualMap(batch.results, cases, baselines);
  const results = cases.map((testCase, index) => {
    const baseline = baselines[index];
    const rule = evaluateRuleText(testCase.jd, testCase.resultId, sourceText(testCase), options.input);
    const resolved = resolveTarget(rule);
    const pendingTarget = (): LtpDecision => ({ supported: false, verdict: '证据待核对', reason: `目标识别失败：${resolved.reason ?? '未知'}`, evidenceText: rule.evidenceText, candidates: [], parseFailures: 0 });
    const before = resolved.target ? applyLtpBefore(baseline, resolved.target, beforeParsedByText) : pendingTarget();
    const after = resolved.target ? applyLtp(baseline, resolved.target, parsedByText) : pendingTarget();
    return {
      case: testCase,
      target: { text: resolved.text, source: resolved.source, reason: resolved.reason },
      baseline,
      before,
      after,
      baselineCorrect: correct(testCase, baseline),
      beforeCorrect: correct(testCase, before),
      afterCorrect: correct(testCase, after),
      diagnosis: diagnosis(testCase, before, after, parsedByText.get(testCase.candidate)),
      beforeRaw: beforeParsedByText.get(testCase.candidate),
      raw: parsedByText.get(testCase.candidate),
    };
  });
  const positives = results.filter((entry) => entry.case.expected === 'support');
  const negatives = results.filter((entry) => entry.case.expected === 'reject');
  const scheme = (name: 'baseline' | 'before' | 'after') => ({
    supportedPositives: positives.filter((entry) => name === 'baseline' ? entry.baselineCorrect : name === 'before' ? entry.beforeCorrect : entry.afterCorrect).length,
    falsePositives: negatives.filter((entry) => (name === 'baseline' ? entry.baseline : name === 'before' ? entry.before : entry.after).supported).length,
    pending: results.filter((entry) => (name === 'baseline' ? entry.baseline : name === 'before' ? entry.before : entry.after).verdict === '证据待核对').length,
    excluded: results.filter((entry) => (name === 'baseline' ? entry.baseline : name === 'before' ? entry.before : entry.after).verdict === '无有效证据').length,
    correctQuotes: positives.filter((entry) => name === 'baseline' ? entry.baselineCorrect : name === 'before' ? entry.beforeCorrect : entry.afterCorrect).length,
    parseFailures: name === 'after' ? results.reduce((total, entry) => total + entry.after.parseFailures, 0) : 0,
  });
  const summary = { total: results.length, positives: positives.length, negatives: negatives.length, baseline: scheme('baseline'), before: scheme('before'), after: scheme('after') };
  const report = {
    createdAt: new Date().toISOString(),
    dataset: options.dataset,
    input: options.input,
    model: batch.model,
    timing: { beforeLoadMs: beforeBatch.loadMs, afterLoadMs: batch.loadMs, beforeParseMs: beforeBatch.parseMs, afterParseMs: batch.parseMs },
    summary,
    results,
  };
  const output = resolve(options.output);
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(`LTP ${batch.model.id}@${batch.model.revision}`);
  for (const [name, label] of [['baseline', 'C纯规则'], ['before', '修改前C+LTP'], ['after', '修改后C+LTP']] as const) {
    const stats = summary[name];
    console.log(`${label}：正例 ${stats.supportedPositives}/${summary.positives}，负例误认 ${stats.falsePositives}/${summary.negatives}，待核对 ${stats.pending}，明确排除 ${stats.excluded}，解析失败 ${stats.parseFailures}`);
  }
  console.log(`耗时：修改前加载 ${beforeBatch.loadMs.toFixed(0)}ms/解析 ${beforeBatch.parseMs.toFixed(0)}ms，修改后加载 ${batch.loadMs.toFixed(0)}ms/解析 ${batch.parseMs.toFixed(0)}ms`);
  for (const entry of results.filter((item) => item.before.verdict !== item.after.verdict || item.before.supported !== item.after.supported)) {
    console.log(`前后差异 ${entry.case.id}：预期 ${entry.case.expected}，修改前 ${entry.before.verdict}，修改后 ${entry.after.verdict}，诊断 ${entry.diagnosis}`);
  }
  console.log(`报告：${output}`);
  if (['blind', 'boundary', 'blind2', 'blind3'].includes(options.dataset)) {
    const pass = (stats: typeof summary.after) => stats.supportedPositives >= 10 && stats.falsePositives === 0;
    console.log(`盲测门槛：C纯规则 ${pass(summary.baseline) ? 'PASS' : 'FAIL'}，修改前 ${pass(summary.before) ? 'PASS' : 'FAIL'}，修改后 ${pass(summary.after) ? 'PASS' : 'FAIL'}`);
    return pass(summary.after) ? 0 : 1;
  }
  return 0;
}

main().then((code) => { process.exitCode = code; }).catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
