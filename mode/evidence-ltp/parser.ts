import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import type { LtpBatchResult } from './types';

export async function parseWithLtp(texts: string[], options: { python?: string; offline?: boolean; script?: string } = {}): Promise<LtpBatchResult> {
  const python = options.python ?? resolve('.venv-ltp/bin/python');
  const script = options.script ?? resolve('mode/evidence-ltp/ltp_parser.py');
  const child = spawn(python, [script], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      HF_HOME: resolve('.ltp-models/huggingface'),
      HF_HUB_OFFLINE: options.offline === false ? '0' : '1',
    },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let stdout = '';
  let stderr = '';
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  child.stdin.end(JSON.stringify({ texts }));
  const code = await new Promise<number>((resolveCode, reject) => {
    child.on('error', reject);
    child.on('close', resolveCode);
  });
  if (code !== 0) throw new Error(`LTP 解析失败（${code}）：${stderr.trim()}`);
  return JSON.parse(stdout) as LtpBatchResult;
}
