import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export interface SharedApi {
  completeAgentRun: Function;
  failAgentRun: Function;
  getActiveRun: Function;
  initializeRegistry: Function;
  listAgentRuns: Function;
  listRepos: Function;
  listWorkItems: Function;
  listWorkspaces: Function;
  startAgentRun: Function;
  updateAgentRunSummary: Function;
  cancelAgentRun: Function;
}

let sharedPromise: Promise<SharedApi> | null = null;

async function importFromFile(filePath: string): Promise<SharedApi> {
  return (await import(pathToFileURL(path.resolve(filePath)).href)) as unknown as SharedApi;
}

export async function loadShared(): Promise<SharedApi> {
  if (!sharedPromise) {
    sharedPromise = (async () => {
      try {
        return (await import("pi-jj-shared")) as unknown as SharedApi;
      } catch {
        const override = process.env.PI_JJ_SHARED_PATH;
        if (override && fs.existsSync(override)) {
          return importFromFile(override);
        }

        const sibling = new URL("../../../../pi-jj-shared/extensions/jj-shared/lib/index.ts", import.meta.url);
        const siblingPath = fileURLToPath(sibling);
        if (fs.existsSync(siblingPath)) {
          return (await import(sibling.href)) as unknown as SharedApi;
        }

        throw new Error(
          "Unable to load pi-jj-shared. Install the dependency or set PI_JJ_SHARED_PATH to its lib/index.ts path.",
        );
      }
    })();
  }

  return sharedPromise;
}
