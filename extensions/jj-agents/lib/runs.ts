import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { ensureAgentsDirs, getAgentsPaths } from "./paths.js";
import { loadShared } from "./shared.js";

export interface ManagedRun {
  id: string;
  workItemId: string;
  cwd: string;
  task: string;
  model?: string;
  status: "running" | "completed" | "failed" | "stopped";
  pid?: number;
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
  logPath: string;
  metaPath: string;
  error?: string;
  summary?: string;
  exitCode?: number;
}

function processExists(pid: number): boolean {
  const result = spawnSync("kill", ["-0", String(pid)], { stdio: "ignore" });
  return result.status === 0;
}

function runnerPath(): string {
  const currentFile = fileURLToPath(import.meta.url);
  return path.resolve(path.dirname(currentFile), "..", "..", "..", "runners", "background-runner.mjs");
}

function tailLogSummary(logPath: string): string | undefined {
  try {
    const content = fs.readFileSync(logPath, "utf8").trim();
    if (!content) return undefined;
    const lines = content.split("\n").slice(-8).map((line) => line.trim()).filter(Boolean);
    return lines.join(" | ").slice(0, 600) || undefined;
  } catch {
    return undefined;
  }
}

export function saveRun(run: ManagedRun): void {
  fs.writeFileSync(run.metaPath, JSON.stringify(run, null, 2) + "\n", "utf8");
}

async function syncRunToShared(cwd: string, run: ManagedRun): Promise<ManagedRun> {
  const shared = await loadShared();
  await shared.initializeRegistry(cwd);

  const summary = run.summary ?? tailLogSummary(run.logPath);
  if (summary) {
    run.summary = summary;
  }

  const active = await shared.getActiveRun(cwd, run.workItemId);
  const isCurrentActive = active && active.id === run.id;

  if (run.status === "running") {
    await shared.updateAgentRunSummary(cwd, run.id, { source: "agents", processId: process.pid }, run.summary, run.summary);
    if (isCurrentActive) {
      await shared.heartbeatAgentRun(cwd, run.id, { status: "running", pid: run.pid, summary: run.summary }, { source: "agents", processId: process.pid });
    }
    return run;
  }

  if (!isCurrentActive && !active) {
    return run;
  }

  if (run.status === "completed") {
    await shared.completeAgentRun(cwd, run.id, run.workItemId, { source: "agents", processId: process.pid }, run.summary);
  } else if (run.status === "failed") {
    await shared.failAgentRun(cwd, run.id, run.workItemId, { source: "agents", processId: process.pid }, run.error ?? run.summary);
  } else if (run.status === "stopped") {
    await shared.cancelAgentRun(cwd, run.id, run.workItemId, { source: "agents", processId: process.pid });
  }

  return run;
}

export async function listRuns(cwd: string): Promise<ManagedRun[]> {
  const paths = getAgentsPaths();
  ensureAgentsDirs(paths);

  const runs = fs
    .readdirSync(paths.runsDir)
    .filter((file) => file.endsWith(".json"))
    .sort()
    .map((file) => {
      const fullPath = path.join(paths.runsDir, file);
      const run = JSON.parse(fs.readFileSync(fullPath, "utf8")) as ManagedRun;
      if (run.status === "running" && run.pid && !processExists(run.pid)) {
        run.status = "failed";
        run.updatedAt = Date.now();
        run.completedAt ??= Date.now();
        run.error ??= "Process is no longer running";
        run.summary ??= tailLogSummary(run.logPath);
        saveRun(run);
      } else {
        run.summary ??= tailLogSummary(run.logPath);
      }
      return run;
    })
    .sort((a, b) => b.createdAt - a.createdAt);

  for (const run of runs) {
    await syncRunToShared(cwd, run);
  }

  return runs;
}

export async function startBackgroundRun(options: {
  cwd: string;
  workItemId: string;
  task: string;
  model?: string;
  piCommand?: string;
}): Promise<ManagedRun> {
  const paths = getAgentsPaths();
  ensureAgentsDirs(paths);
  const shared = await loadShared();
  await shared.initializeRegistry(options.cwd);

  const runRecord = await shared.startAgentRun(
    options.cwd,
    {
      workItemId: options.workItemId,
      mode: "background",
      model: options.model,
      summary: options.task,
    },
    { source: "agents", processId: process.pid },
  );

  const id = runRecord.id;
  const logPath = path.join(paths.logsDir, `${id}.log`);
  const metaPath = path.join(paths.runsDir, `${id}.json`);
  const now = Date.now();

  const runner = spawn(
    process.execPath,
    [
      runnerPath(),
      "--run-id",
      id,
      "--work-item-id",
      options.workItemId,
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
    workItemId: options.workItemId,
    cwd: options.cwd,
    task: options.task,
    model: options.model,
    status: "running",
    pid: runner.pid,
    createdAt: now,
    updatedAt: now,
    logPath,
    metaPath,
    summary: options.task,
  };

  saveRun(run);
  await shared.heartbeatAgentRun(options.cwd, run.id, { pid: runner.pid, status: "running", summary: options.task }, { source: "agents", processId: process.pid });
  return run;
}

export async function stopRun(cwd: string, runId: string): Promise<ManagedRun> {
  const run = (await listRuns(cwd)).find((item) => item.id === runId);
  if (!run) throw new Error(`Run not found: ${runId}`);
  if (run.pid && processExists(run.pid)) {
    process.kill(run.pid, "SIGTERM");
  }
  run.status = "stopped";
  run.updatedAt = Date.now();
  run.completedAt ??= Date.now();
  saveRun(run);

  const shared = await loadShared();
  await shared.cancelAgentRun(cwd, run.id, run.workItemId, { source: "agents", processId: process.pid });
  return run;
}
