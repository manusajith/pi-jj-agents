# pi-jj-agents

A pi package for managed background pi runs tied to shared `jj` suite work items.

## What this package does today

- starts background pi runs for the current workspace's linked work item
- persists run lifecycle data in `pi-jj-shared`
- keeps lightweight local run metadata and logs under `~/.pi/agent/jj-agents`
- can sync detached run files back into shared registry state
- can stop tracked runs and reflect cancellation in shared state

This package is the managed-run foundation for the broader `pi-jj-suite`.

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

### `/agent-sync`
Sync local detached run files into the shared registry and insert the run list into the editor.

### `/agent-start <task>`
Start a managed background pi run for the current workspace's linked work item.

### `/agent-list`
Insert the current run list into the editor.

### `/agent-stop <run-id>`
Stop a tracked run by id and mark it cancelled in shared state.

### `/agent-log`
Insert the newest run log path into the editor.

## Tool

### `jj_agent_start`
Start a managed background run programmatically.

Parameters:
- `task`
- `model` (optional)
- `cwd` (optional)
- `workItemId` (optional)

If `workItemId` is omitted, the current workspace must already be linked to a work item in shared state.

## Shared registry integration

This package uses `pi-jj-shared` as the canonical state layer for:
- run creation
- active run binding to work items
- run completion/failure/cancellation state
- run summaries used by other suite packages

## Runtime storage

```text
~/.pi/agent/jj-agents/
  runs/
  logs/
```

Each local run file stores:
- id
- work item id
- cwd
- task
- model
- status
- pid
- timestamps
- summary/log path

## Environment

If `pi` is not on your `PATH`, set:

```bash
export PI_JJ_AGENTS_PI_CMD=/path/to/pi
```

If `pi-jj-shared` is not installed in a local source setup, you can optionally point at its library entrypoint:

```bash
export PI_JJ_SHARED_PATH=/path/to/pi-jj-shared/extensions/jj-shared/lib/index.ts
```

## Development

```bash
npm run check
npm run pack:dry-run
```

## Notes

- This phase integrates background runs with shared suite state, but it is still not the full RPC-based orchestration described in the long-term suite docs.
- Background runs are detached child processes that write logs and local status files, then get reconciled into shared registry state.
- Current workspace resolution expects the workspace and its linked work item to already exist in shared state.
