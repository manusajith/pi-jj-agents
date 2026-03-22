import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { loadShared } from "./shared.js";

function runJj(args: string[], cwd: string): string {
  const result = spawnSync("jj", args, {
    cwd,
    encoding: "utf8",
    stdio: "pipe",
  });

  if (result.status !== 0) {
    throw new Error(result.stderr.trim() || result.stdout.trim() || `jj ${args.join(" ")} failed`);
  }

  return result.stdout.trim();
}

function currentWorkspaceName(cwd: string): string | null {
  const output = runJj(["workspace", "list", "--color=never"], cwd);
  return output
    .split("\n")
    .map((line) => line.trim())
    .find((line) => line.startsWith("*"))
    ?.slice(1)
    .trim()
    .split(/\s+/)[0] ?? null;
}

function canonicalPath(input: string): string {
  try {
    return fs.realpathSync(input);
  } catch {
    return input;
  }
}

export interface AgentContextResolution {
  repo: any;
  workspace: any;
  workItem: any;
  workspaceRoot: string;
}

export async function resolveCurrentWorkItemContext(cwd: string): Promise<AgentContextResolution> {
  const shared = await loadShared();
  await shared.initializeRegistry(cwd);

  const repoRoot = runJj(["root"], cwd);
  const repoCanonicalPath = canonicalPath(repoRoot);
  const repo = (await shared.listRepos(cwd, true)).find((item: any) => item.canonicalPath === repoCanonicalPath);
  if (!repo) {
    throw new Error("Current repo is not registered in pi-jj-shared. Run /jj-suite-repo-add first.");
  }

  const workspaceRoot = repoRoot;
  const workspaceCanonicalPath = canonicalPath(workspaceRoot);
  const workspaceName = currentWorkspaceName(cwd);
  const workspace = (await shared.listWorkspaces(cwd, { repoId: repo.id, includeArchived: true })).find(
    (item: any) => item.canonicalPath === workspaceCanonicalPath || (workspaceName ? item.name === workspaceName : false),
  );

  if (!workspace) {
    throw new Error("Current workspace is not registered. Run /ws-sync first.");
  }

  const workItem = (await shared.listWorkItems(cwd, { workspaceId: workspace.id, includeArchived: true })).find(
    (item: any) => item.status !== "archived",
  );

  if (!workItem) {
    throw new Error("Current workspace has no linked work item. Create one with /ws-new-task or bind one first.");
  }

  return { repo, workspace, workItem, workspaceRoot };
}
