// The few pieces of Node the naturalist script needs, typed by hand.
// The project has no Node type package installed (and this task adds no dependencies), so the script
// reaches Node through this one small file instead of importing 'node:fs' directly.

interface Fs {
  readFileSync(path: string, encoding: 'utf8'): string;
  writeFileSync(path: string, data: string): void;
  mkdirSync(path: string, options: { recursive: boolean }): void;
  existsSync(path: string): boolean;
}
interface ChildProcess {
  spawnSync(
    command: string,
    args: string[],
    options: { input?: string; encoding: 'utf8'; env?: Record<string, string | undefined>; cwd?: string; timeout?: number; maxBuffer?: number },
  ): { status: number | null; stdout: string; stderr: string; error?: Error };
}
interface Os {
  tmpdir(): string;
  homedir(): string;
}
interface Path {
  dirname(path: string): string;
  join(...parts: string[]): string;
  resolve(...parts: string[]): string;
}
interface Proc {
  argv: string[];
  env: Record<string, string | undefined>;
  exitCode?: number;
  getBuiltinModule(name: string): unknown;
}

export const proc = (globalThis as unknown as { process: Proc }).process;
export const fs = proc.getBuiltinModule('node:fs') as Fs;
export const childProcess = proc.getBuiltinModule('node:child_process') as ChildProcess;
export const os = proc.getBuiltinModule('node:os') as Os;
export const path = proc.getBuiltinModule('node:path') as Path;
