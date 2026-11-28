// Consistent per-item output for every command: ✓ done, – skipped, ✗ failed.
// A command that reported any ✗ exits non-zero (contracts/admin-cli.md).

export type Outcome = "ok" | "skip" | "fail";

export interface Reporter {
  ok(message: string): void;
  skip(message: string): void;
  fail(message: string): void;
  info(message: string): void;
  readonly failures: number;
  readonly lines: string[];
}

export function createReporter(write: (line: string) => void = (l) => console.log(l)): Reporter {
  let failures = 0;
  const lines: string[] = [];
  const emit = (line: string) => {
    lines.push(line);
    write(line);
  };
  return {
    ok: (m) => emit(`✓ ${m}`),
    skip: (m) => emit(`– ${m}`),
    fail: (m) => {
      failures += 1;
      emit(`✗ ${m}`);
    },
    info: (m) => emit(`  ${m}`),
    get failures() {
      return failures;
    },
    lines,
  };
}

export function exitCodeFor(reporter: Reporter): number {
  return reporter.failures > 0 ? 1 : 0;
}
