import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export interface AgentsPaths {
  root: string;
  runsDir: string;
  logsDir: string;
}

export function getAgentsPaths(): AgentsPaths {
  const root = path.join(os.homedir(), ".pi", "agent", "jj-agents");
  return {
    root,
    runsDir: path.join(root, "runs"),
    logsDir: path.join(root, "logs"),
  };
}

export function ensureAgentsDirs(paths: AgentsPaths): void {
  [paths.root, paths.runsDir, paths.logsDir].forEach((dir) => fs.mkdirSync(dir, { recursive: true }));
}
