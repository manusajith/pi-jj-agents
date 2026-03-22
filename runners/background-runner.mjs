#!/usr/bin/env node

import fs from "node:fs";
import { spawn } from "node:child_process";

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 2) {
    const key = argv[i]?.replace(/^--/, "");
    const value = argv[i + 1];
    if (key) args[key] = value;
  }
  return args;
}

const args = parseArgs(process.argv);
const runId = args["run-id"];
const cwd = args["cwd"];
const task = args["task"];
const workItemId = args["work-item-id"];
const metaPath = args["meta-path"];
const logPath = args["log-path"];
const piCommand = args["pi-command"] || "pi";
const model = args["model"];

function writeMeta(patch) {
  const current = fs.existsSync(metaPath) ? JSON.parse(fs.readFileSync(metaPath, "utf8")) : {};
  const next = {
    ...current,
    ...patch,
    id: runId,
    workItemId,
    cwd,
    task,
    model,
    metaPath,
    logPath,
  };
  fs.writeFileSync(metaPath, JSON.stringify(next, null, 2) + "\n", "utf8");
}

const logStream = fs.createWriteStream(logPath, { flags: "a" });
writeMeta({ status: "running", updatedAt: Date.now() });

const child = spawn(
  piCommand,
  [
    "-p",
    "--no-session",
    ...(model ? ["--model", model] : []),
    task,
  ],
  {
    cwd,
    stdio: ["ignore", "pipe", "pipe"],
  },
);

child.stdout.pipe(logStream);
child.stderr.pipe(logStream);

child.on("close", (code) => {
  writeMeta({
    status: code === 0 ? "completed" : "failed",
    updatedAt: Date.now(),
    completedAt: Date.now(),
    exitCode: code ?? 1,
    error: code === 0 ? undefined : `pi exited with code ${code ?? 1}`,
  });
  logStream.end();
});

child.on("error", (error) => {
  writeMeta({
    status: "failed",
    updatedAt: Date.now(),
    completedAt: Date.now(),
    error: error.message,
  });
  logStream.end();
});
