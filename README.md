# pi-jj-agents

A pi package for lightweight managed pi runs tied to a `jj` workspace or repository cwd.

## What this package does today

- starts background pi runs with persisted metadata under `~/.pi/agent/jj-agents`
- lists tracked runs
- stops tracked runs
- exposes a tool the main agent can call to launch a background run
- stores logs for later inspection

This package is an MVP toward the broader `pi-jj-suite` agent-management layer.

## Install

From this repo directory:

```bash
pi install .
```

After publishing:

```bash
pi install npm:pi-jj-agents
```

## Commands

### `/agent-start <task>`
Start a managed background pi run in the current working directory.

### `/agent-list`
Insert the current run list into the editor.

### `/agent-stop <run-id>`
Stop a tracked run by id.

### `/agent-log`
Insert the newest run log path into the editor.

## Tool

### `jj_agent_start`
Start a managed background run programmatically.

Parameters:
- `task`
- `model` (optional)
- `cwd` (optional)

## Runtime storage

```text
~/.pi/agent/jj-agents/
  runs/
  logs/
```

Each run stores:
- id
- cwd
- task
- model
- status
- pid
- timestamps
- log path

## Environment

If `pi` is not on your `PATH`, set:

```bash
export PI_JJ_AGENTS_PI_CMD=/path/to/pi
```

## Development

```bash
npm run check
npm run pack:dry-run
```

## Notes

- This is a lightweight managed-run MVP, not a full RPC orchestration layer yet.
- Background runs are detached child processes that write logs and status files.
- Use this package for execution lifecycle basics; keep dashboard and review concerns in separate packages.
