// Thin, mockable wrappers around the `gh` and `aws` CLIs. The organizer is already signed in to
// both; the CLI never handles credentials itself.

import { execFile } from "node:child_process";

export interface ExecResult {
  stdout: string;
  stderr: string;
  code: number;
}

export type Runner = (
  cmd: string,
  args: string[],
  opts?: { input?: string; cwd?: string },
) => Promise<ExecResult>;

export const runProcess: Runner = (cmd, args, opts = {}) =>
  new Promise((resolve) => {
    const child = execFile(
      cmd,
      args,
      { cwd: opts.cwd, maxBuffer: 32 * 1024 * 1024, env: process.env },
      (error, stdout, stderr) => {
        // A numeric code is the process exit status; a string (e.g. ENOENT) means it never ran.
        const raw = (error as { code?: unknown } | null)?.code;
        const code = !error ? 0 : typeof raw === "number" ? raw : 127;
        resolve({ stdout: String(stdout), stderr: String(stderr), code });
      },
    );
    if (opts.input !== undefined) {
      child.stdin?.end(opts.input);
    }
  });

export class CommandError extends Error {
  constructor(
    readonly cmd: string,
    readonly args: string[],
    readonly result: ExecResult,
  ) {
    super(
      `${cmd} ${args.join(" ")} failed (${result.code}): ${result.stderr.trim() || result.stdout.trim()}`,
    );
  }
}

export interface Clis {
  gh(args: string[], opts?: { input?: string; cwd?: string }): Promise<ExecResult>;
  aws(args: string[], opts?: { input?: string; cwd?: string }): Promise<ExecResult>;
  run(cmd: string, args: string[], opts?: { input?: string; cwd?: string }): Promise<ExecResult>;
}

export function createClis(runner: Runner = runProcess, region?: string): Clis {
  return {
    gh: (args, opts) => runner("gh", args, opts),
    aws: (args, opts) => runner("aws", region ? [...args, "--region", region] : args, opts),
    run: (cmd, args, opts) => runner(cmd, args, opts),
  };
}

/** Run and throw CommandError on a non-zero exit. */
export async function must(
  call: Promise<ExecResult>,
  cmd: string,
  args: string[],
): Promise<ExecResult> {
  const result = await call;
  if (result.code !== 0) throw new CommandError(cmd, args, result);
  return result;
}

/** Parse JSON output; returns undefined for empty output. */
export function json<T>(result: ExecResult): T | undefined {
  const text = result.stdout.trim();
  return text ? (JSON.parse(text) as T) : undefined;
}
