import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { DATASETS } from './dataset';
import { compareCase, summarize } from './experiment';
import { DEFAULT_MODEL_ID, DEFAULT_MODEL_REVISION, loadLocalNliModel } from './nli';
import type { CaseComparison, DatasetSplit, EvidenceCase, ExperimentReport } from './types';

interface CliOptions {
  dataset: DatasetSplit;
  input: 'resume' | 'supplement';
  output: string;
  modelId: string;
  revision: string;
  threshold: number;
  margin: number;
  offline: boolean;
  rulesOnly: boolean;
  help: boolean;
}

function usage(): string {
  return [
    '用法：npm run evidence:verify -- [选项]',
    '',
    '  --dataset regression|shared|debug|heldout|dev|blind|blind2|blind3|blind4|blind5|blind6|blind7|blind8|blind9|blind10|blind11   数据集（默认 dev）',
    '  --input resume|supplement          简历原文或手动补充（默认 resume）',
    '  --threshold <0..1>                 entailment 最低分数（默认 0.55）',
    '  --margin <0..1>                    entailment 与次高标签的最低间隔（默认 0.10）',
    '  --model <id>                       本地 ONNX 模型 ID',
    '  --revision <sha>                   模型 revision',
    '  --offline                          仅使用本地模型缓存',
    '  --rules-only                       只运行规则，不加载模型',
    '  --output <file>                     JSON 报告路径',
    '  --help                             显示帮助',
  ].join('\n');
}

function parseArgs(args: string[]): CliOptions {
  const options: CliOptions = {
    dataset: 'dev',
    input: 'resume',
    output: '',
    modelId: DEFAULT_MODEL_ID,
    revision: DEFAULT_MODEL_REVISION,
    threshold: 0.55,
    margin: 0.1,
    offline: false,
    rulesOnly: false,
    help: false,
  };
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    const next = () => {
      const value = args[index + 1];
      if (!value) throw new Error(`${arg} 缺少参数。`);
      index += 1;
      return value;
    };
    if (arg === '--dataset') {
      const value = next();
      if (!['regression', 'shared', 'debug', 'heldout', 'dev', 'blind', 'blind2', 'blind3', 'blind4', 'blind5', 'blind6', 'blind7', 'blind8', 'blind9', 'blind10', 'blind11'].includes(value)) throw new Error('--dataset 必须是 regression、shared、debug、heldout、dev、blind、blind2、blind3、blind4、blind5、blind6、blind7、blind8、blind9、blind10 或 blind11。');
      options.dataset = value as DatasetSplit;
    } else if (arg === '--input') {
      const value = next();
      if (value !== 'resume' && value !== 'supplement') throw new Error('--input 只能是 resume 或 supplement。');
      options.input = value;
    } else if (arg === '--threshold') options.threshold = Number(next());
    else if (arg === '--margin') options.margin = Number(next());
    else if (arg === '--model') options.modelId = next();
    else if (arg === '--revision') options.revision = next();
    else if (arg === '--offline') options.offline = true;
    else if (arg === '--rules-only') options.rulesOnly = true;
    else if (arg === '--output') options.output = next();
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw new Error(`未知参数：${arg}`);
  }
  if (options.threshold < 0 || options.threshold > 1 || options.margin < 0 || options.margin > 1) {
    throw new Error('阈值必须在 0 到 1 之间。');
  }
  if (!options.output) {
    options.output = `mode/evidence-verifier/results/${options.dataset}${options.input === 'supplement' ? '-supplement' : ''}.json`;
  }
  return options;
}

async function transformersVersion(): Promise<string> {
  const pkg = JSON.parse(await readFile(resolve('node_modules/@huggingface/transformers/package.json'), 'utf8')) as { version?: string };
  return pkg.version ?? 'unknown';
}

function fingerprint(cases: readonly EvidenceCase[]): string {
  return createHash('sha256').update(JSON.stringify(cases.map(({ id, expected, jd, resultId, candidate, quote }) => ({ id, expected, jd, resultId, candidate, quote })))).digest('hex');
}

function printFailures(results: CaseComparison[], scheme: 'baseline' | 'ruleFirst' | 'ruleFirstModel'): void {
  const failures = results.filter((entry) => scheme === 'baseline' ? !entry.baselineCorrect : scheme === 'ruleFirst' ? !entry.ruleFirstCorrect : !entry.ruleFirstModelCorrect);
  for (const entry of failures) {
    const decision = scheme === 'baseline' ? entry.baseline : scheme === 'ruleFirst' ? entry.ruleFirst : entry.ruleFirstModel;
    console.log(`失败 [${scheme}] ${entry.case.direction} ${entry.case.id}：预期 ${entry.case.expected}，实际 ${decision.verdict}`);
    console.log(`  原句：${entry.case.candidate}`);
    if (scheme !== 'baseline') {
      const targetText = 'targetText' in decision ? decision.targetText ?? '' : '';
      const targetSource = 'targetSource' in decision ? decision.targetSource ?? '' : '';
      const targetReason = 'targetReason' in decision ? decision.targetReason ?? '' : '';
      const covered = 'coveredObjects' in decision ? decision.coveredObjects ?? [] : [];
      const missing = 'missingObjects' in decision ? decision.missingObjects ?? [] : [];
      console.log(`  目标：${targetText || '未识别'}；来源：${targetSource || 'unknown'}；覆盖：${covered.join('、') || '无'}；缺少：${missing.join('、') || '无'}${targetReason ? `；原因：${targetReason}` : ''}`);
      const candidates = 'candidates' in decision ? decision.candidates : [];
      for (const candidate of candidates) {
        console.log(`  候选：${candidate.text}`);
        for (const claim of candidate.claims) {
          console.log(`    动作：${claim.action}；对象：${claim.object || '缺失'}；限定：${claim.qualifier || '无'}；条件：${claim.conditions.map((condition) => `${condition.label}=${condition.status}`).join('，') || '无'}；行为人：${claim.actor}；职责：${claim.role}；状态：${claim.completion}`);
        }
        console.log(`    规则：${candidate.rule.verdict}；${candidate.reasons.join('；')}`);
        for (const reviewed of candidate.reviewedClaims ?? []) {
          console.log(`    模型：${reviewed.decision.label}，支持 ${reviewed.decision.scores.entailment.toFixed(3)}`);
        }
      }
    }
  }
}

async function main(): Promise<number> {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(usage());
    return 0;
  }
  const started = performance.now();
  const model = options.rulesOnly ? null : await loadLocalNliModel({
    modelId: options.modelId,
    revision: options.revision,
    offline: options.offline,
  });
  const baseCases = DATASETS[options.dataset];
  const cases = baseCases.map((testCase) => options.input === 'supplement'
    ? { ...testCase, id: `${testCase.id}-supplement`, input: 'supplement' as const }
    : { ...testCase, input: 'resume' as const });
  const results: CaseComparison[] = [];
  for (const testCase of cases) results.push(await compareCase(testCase, model, { entailment: options.threshold, margin: options.margin }));
  const { summary, byDirection } = summarize(results);
  const totalMs = performance.now() - started;
  const modelMs = results.reduce((total, entry) => total + entry.ruleFirstModel.candidates.reduce(
    (sum, candidate) => sum + (candidate.reviewedClaims?.reduce((value, reviewed) => value + reviewed.decision.durationMs, 0) ?? 0),
    0,
  ), 0);
  const report: ExperimentReport = {
    createdAt: new Date().toISOString(),
    dataset: options.dataset,
    datasetFingerprint: fingerprint(cases),
    config: {
      modelId: options.modelId,
      modelRevision: options.revision,
      dtype: 'q8',
      transformersJsVersion: await transformersVersion(),
      entailmentThreshold: options.threshold,
      marginThreshold: options.margin,
      maxLength: 512,
      device: 'cpu',
      labelMapping: model?.labelMapping ?? { '0': 'entailment', '1': 'neutral', '2': 'contradiction' },
      input: options.input,
    },
    timing: {
      modelLoadMs: model?.modelLoadMs ?? 0,
      ruleMs: totalMs - (model?.modelLoadMs ?? 0) - modelMs,
      modelMs,
      totalMs,
    },
    summary,
    byDirection,
    results,
  };
  const output = resolve(options.output);
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  for (const [direction, stats] of Object.entries(byDirection)) {
    console.log(`${direction}：A 正 ${stats.baselineSupportedPositives}/${stats.positives} 负 ${stats.baselineRejectedNegatives}/${stats.negatives}；C规则 正 ${stats.ruleFirstSupportedPositives}/${stats.positives} 负 ${stats.ruleFirstRejectedNegatives}/${stats.negatives}；C模型 正 ${stats.ruleFirstModelSupportedPositives}/${stats.positives} 负 ${stats.ruleFirstModelRejectedNegatives}/${stats.negatives}`);
  }
  for (const [name, scheme] of Object.entries({ A: summary.baseline, 'C规则': summary.ruleFirst, 'C模型': summary.ruleFirstModel })) {
    console.log(`${name} 汇总：正例 ${scheme.supportedPositives}/${summary.positives}，反例 ${scheme.rejectedNegatives}/${summary.negatives}，明确排除 ${scheme.excludedCount}，待核对 ${scheme.pendingCount}，模型调用 ${scheme.modelCalls}`);
  }
  console.log(`耗时：加载 ${report.timing.modelLoadMs.toFixed(0)}ms，规则 ${report.timing.ruleMs.toFixed(0)}ms，模型 ${report.timing.modelMs.toFixed(0)}ms，总计 ${report.timing.totalMs.toFixed(0)}ms`);
  printFailures(results, 'baseline');
  printFailures(results, 'ruleFirst');
  printFailures(results, 'ruleFirstModel');
  console.log(`报告：${output}`);

  if (options.dataset === 'blind' || options.dataset === 'blind2' || options.dataset === 'blind3' || options.dataset === 'blind4' || options.dataset === 'blind5' || options.dataset === 'blind6' || options.dataset === 'blind7' || options.dataset === 'blind8' || options.dataset === 'blind9' || options.dataset === 'blind10' || options.dataset === 'blind11') {
    const passes = (scheme: typeof summary.baseline) => scheme.rejectedNegatives === summary.negatives && scheme.supportedPositives >= 10;
    const baselinePass = passes(summary.baseline);
    const ruleFirstPass = passes(summary.ruleFirst);
    const ruleFirstModelPass = passes(summary.ruleFirstModel);
    console.log(`盲测门槛：A ${baselinePass ? 'PASS' : 'FAIL'}，C规则 ${ruleFirstPass ? 'PASS' : 'FAIL'}，C模型 ${ruleFirstModelPass ? 'PASS' : 'FAIL'}`);
    return baselinePass && ruleFirstPass && ruleFirstModelPass ? 0 : 1;
  }
  return 0;
}

main().then((code) => {
  process.exitCode = code;
}).catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
