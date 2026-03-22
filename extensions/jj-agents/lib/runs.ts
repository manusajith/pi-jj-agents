import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ensureAgentsDirs, getAgentsPaths } from "./paths.js";

export interface ManagedRun {
  id: string;
  cwd: string;
  task: string;
  model?: string;
  status: "running" | "completed" | "failed" | "stopped";
  pid?: number;
  createdAt: number;
  updatedAt: number;
  logPath: string;
  metaPath: string;
  error?: string;
}

function randomId(): string {
  return `run_${Math.random().toString(36).slice(2, 10)}`;
}

function processExists(pid: number): boolean {
  const result = spawnSync("kill", ["-0", String(pid)], { stdio: "ignore" });
  return result.status === 0;
}

function runnerPath(): string {
  const currentFile = fileURLToPath(import.meta.url);
  return path.resolve(path.dirname(currentFile), "..", "..", "..", "runners", "background-runner.mjs");
}

export function saveRun(run: ManagedRun): void {
  fs.writeFileSync(run.metaPath, JSON.stringify(run, null, 2) + "\n", "utf8");
}

export function listRuns(): ManagedRun[] {
  const paths = getAgentsPaths();
  ensureAgentsDirs(paths);

  return fs
    .readdirSync(paths.runsDir)
    .filter((file) => file.endsWith(".json"))
    .sort()
    .map((file) => {
      const fullPath = path.join(paths.runsDir, file);
      const run = JSON.parse(fs.readFileSync(fullPath, "utf8")) as ManagedRun;
      if (run.status === "running" && run.pid && !processExists(run.pid)) {
        run.status = "failed";
        run.updatedAt = Date.now();
        run.error ??= "Process is no longer running";
        saveRun(run);
      }
      return run;
    })
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function startBackgroundRun(options: {
  cwd: string;
  task: string;
  model?: string;
  piCommand?: string;
}): ManagedRun {
  const paths = getAgentsPaths();
  ensureAgentsDirs(paths);

  const id = randomId();
  const logPath = path.join(paths.logsDir, `${id}.log`);
  const metaPath = path.join(paths.runsDir, `${id}.json`);
  const now = Date.now();

  const runner = spawn(
    process.execPath,
    [
      runnerPath(),
      "--run-id",
      id,
      "--cwd",
      options.cwd,
      "--task",
      options.task,
      "--meta-path",
      metaPath,
      "--log-path",
      logPath,
      "--pi-command",
      options.piCommand || process.env.PI_JJ_AGENTS_PI_CMD || "pi",
      ...(options.model ? ["--model", options.model] : []),
    ],
    {
      cwd: options.cwd,
      detached: true,
      stdio: "ignore",
    },
  );

  runner.unref();

  const run: ManagedRun = {
    id,
    cwd: options.cwd,
    task: options.task,
    model: options.model,
    status: "running",
    pid: runner.pid,
    createdAt: now,
    updatedAt: now,
    logPath,
    metaPath,
  };

  saveRun(run);
  return run;
}

export function stopRun(runId: string): ManagedRun {
  const run = listRuns().find((item) => item.id === runId);
  if (!run) throw new Error(`Run not found: ${runId}`);
  if (run.pid && processExists(run.pid)) {
    process.kill(run.pid, "SIGTERM");
  }
  run.status = "stopped";
  run.updatedAt = Date.now();
  saveRun(run);
  return run;
}
