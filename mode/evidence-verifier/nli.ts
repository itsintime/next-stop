import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  AutoModelForSequenceClassification,
  AutoTokenizer,
  env,
} from '@huggingface/transformers';
import type { NliLabel, NliScores } from './types';

export const DEFAULT_MODEL_ID = 'onnx-community/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7-ONNX';
export const DEFAULT_MODEL_REVISION = 'cdc8277b4682665e2f2e87cd83da7da07b153d75';
export const DEFAULT_CACHE_DIR = resolve('.models/huggingface');

const EXPECTED_LABELS: Record<string, NliLabel> = {
  '0': 'entailment',
  '1': 'neutral',
  '2': 'contradiction',
};

export interface LocalNliModel {
  predict(premise: string, hypothesis: string): Promise<{ label: NliLabel; scores: NliScores; durationMs: number }>;
  modelLoadMs: number;
  labelMapping: Record<string, NliLabel>;
}

function softmax(logits: number[]): number[] {
  const max = Math.max(...logits);
  const exponentials = logits.map((value) => Math.exp(value - max));
  const sum = exponentials.reduce((total, value) => total + value, 0);
  return exponentials.map((value) => value / sum);
}

function validateLabelMapping(id2label: unknown): Record<string, NliLabel> {
  if (!id2label || typeof id2label !== 'object') throw new Error('模型配置缺少 id2label，无法确认 NLI 标签映射。');
  const mapping = Object.fromEntries(
    Object.entries(id2label as Record<string, unknown>).map(([index, label]) => [index, String(label).toLowerCase()]),
  ) as Record<string, string>;
  for (const [index, expected] of Object.entries(EXPECTED_LABELS)) {
    if (mapping[index] !== expected) {
      throw new Error(`模型标签映射不符合预期：${index}=${mapping[index] ?? 'missing'}，应为 ${expected}。`);
    }
  }
  return EXPECTED_LABELS;
}

export async function loadLocalNliModel(options: {
  modelId?: string;
  revision?: string;
  cacheDir?: string;
  offline?: boolean;
  maxLength?: number;
} = {}): Promise<LocalNliModel> {
  const modelId = options.modelId ?? DEFAULT_MODEL_ID;
  const revision = options.revision ?? DEFAULT_MODEL_REVISION;
  const maxLength = options.maxLength ?? 512;
  env.cacheDir = options.cacheDir ?? DEFAULT_CACHE_DIR;
  env.allowLocalModels = true;
  env.allowRemoteModels = !options.offline;
  env.useFSCache = true;
  if (env.backends.onnx.wasm) env.backends.onnx.wasm.numThreads = 1;

  const cacheDir = options.cacheDir ?? DEFAULT_CACHE_DIR;
  const localPath = resolve(cacheDir, modelId, revision);
  if (options.offline && !existsSync(localPath)) {
    throw new Error(`本地模型缓存不存在：${localPath}。请先联网运行一次以下载模型。`);
  }
  const source = options.offline ? localPath : modelId;
  const started = performance.now();
  const pretrainedOptions = { revision, local_files_only: options.offline ?? false };
  const [tokenizer, model] = await Promise.all([
    AutoTokenizer.from_pretrained(source, pretrainedOptions),
    AutoModelForSequenceClassification.from_pretrained(source, {
      ...pretrainedOptions,
      dtype: 'q8',
      device: 'cpu',
    }),
  ]);
  const modelLoadMs = performance.now() - started;
  const labelMapping = validateLabelMapping((model as unknown as { config?: { id2label?: unknown } }).config?.id2label);

  return {
    modelLoadMs,
    labelMapping,
    async predict(premise, hypothesis) {
      const inferenceStarted = performance.now();
      const inputs = await tokenizer(premise, {
        text_pair: hypothesis,
        padding: true,
        truncation: true,
        max_length: maxLength,
      });
      const output = await model(inputs);
      const logits = (output as unknown as { logits: { tolist(): unknown } }).logits.tolist();
      const row = Array.isArray(logits) && Array.isArray(logits[0]) ? logits[0] as number[] : logits as number[];
      if (row.length !== 3 || row.some((value) => typeof value !== 'number' || !Number.isFinite(value))) {
        throw new Error(`模型输出形状异常：${JSON.stringify(logits)}`);
      }
      const probabilities = softmax(row);
      const scores: NliScores = {
        entailment: probabilities[0],
        neutral: probabilities[1],
        contradiction: probabilities[2],
      };
      const label = (Object.entries(scores).sort((left, right) => right[1] - left[1])[0]?.[0] ?? 'neutral') as NliLabel;
      return { label, scores, durationMs: performance.now() - inferenceStarted };
    },
  };
}
