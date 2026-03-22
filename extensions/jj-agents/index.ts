import fs from "node:fs";
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import { Text } from "@mariozechner/pi-tui";
import { Type } from "@sinclair/typebox";
import { ensureAgentsDirs, getAgentsPaths } from "./lib/paths.js";
import { listRuns, startBackgroundRun, stopRun, type ManagedRun } from "./lib/runs.js";

function renderRuns(runs: ManagedRun[]): string {
  return [
    "# managed jj agent runs",
    "",
    ...runs.map((run) => `- ${run.id} [${run.status}]${run.model ? ` ${run.model}` : ""} — ${run.task}`),
  ].join("\n");
}

function collapsedRuns(runs: ManagedRun[], theme: any): string {
  if (runs.length === 0) return theme.fg("muted", "No managed runs");
  return runs
    .slice(0, 5)
    .map((run) => {
      const color = run.status === "completed" ? "success" : run.status === "running" ? "warning" : "error";
      return `${theme.fg(color, run.status)} ${theme.fg("accent", run.id)} ${theme.fg("muted", run.task)}`;
    })
    .join("\n");
}

export default function jjAgentsExtension(pi: ExtensionAPI) {
  pi.registerTool({
    name: "jj_agent_start",
    label: "JJ Agent Start",
    description: "Start a background pi run for the current jj workspace and persist lightweight run metadata.",
    promptSnippet: "Start a background managed pi run for the current workspace.",
    parameters: Type.Object({
      task: Type.String({ description: "Prompt/task for the agent" }),
      model: Type.Optional(Type.String({ description: "Optional pi model" })),
      cwd: Type.Optional(Type.String({ description: "Working directory for the run" })),
    }),
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const run = startBackgroundRun({ cwd: params.cwd ?? ctx.cwd, task: params.task, model: params.model });
      return {
        content: [{ type: "text", text: `Started run ${run.id}` }],
        details: run,
      };
    },
    renderCall(args, theme) {
      return new Text(
        `${theme.fg("toolTitle", theme.bold("jj_agent_start"))}\n${theme.fg("dim", args.task)}`,
        0,
        0,
      );
    },
  });

  pi.registerCommand("agent-start", {
    description: "Start a managed background pi run: /agent-start <task>",
    handler: async (args, ctx) => {
      const task = args.trim();
      if (!task) {
        ctx.ui.notify("Usage: /agent-start <task>", "error");
        return;
      }
      const run = startBackgroundRun({ cwd: ctx.cwd, task });
      ctx.ui.notify(`Started ${run.id}`, "success");
    },
  });

  pi.registerCommand("agent-list", {
    description: "List managed background agent runs",
    handler: async (_args, ctx) => {
      const runs = listRuns();
      ctx.ui.setEditorText(renderRuns(runs));
      ctx.ui.notify(`Found ${runs.length} runs`, "info");
    },
  });

  pi.registerCommand("agent-stop", {
    description: "Stop a managed run: /agent-stop <run-id>",
    handler: async (args, ctx) => {
      const runId = args.trim();
      if (!runId) {
        ctx.ui.notify("Usage: /agent-stop <run-id>", "error");
        return;
      }
      const run = stopRun(runId);
      ctx.ui.notify(`Stopped ${run.id}`, "warning");
    },
  });

  pi.registerCommand("agent-log", {
    description: "Insert the latest managed run log path into the editor",
    handler: async (_args, ctx) => {
      const run = listRuns()[0];
      if (!run) {
        ctx.ui.notify("No runs found", "info");
        return;
      }
      ctx.ui.setEditorText(`@${run.logPath}`);
      ctx.ui.notify(`Inserted ${run.logPath}`, "info");
    },
  });

  pi.on("session_start", async (_event, ctx) => {
    const paths = getAgentsPaths();
    ensureAgentsDirs(paths);
    const runs = listRuns();
    const active = runs.filter((run) => run.status === "running").length;
    ctx.ui.setStatus("jj-agents", ctx.ui.theme.fg("accent", `agents:${active}`));
    if (active > 0 && ctx.hasUI) {
      ctx.ui.setWidget("jj-agents", [collapsedRuns(runs, ctx.ui.theme)]);
    }
  });
}
