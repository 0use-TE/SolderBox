import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";

export interface UpdateState {
  status: "idle" | "checking" | "available" | "latest" | "downloading" | "error";
  version?: string;
  progress?: number;
  message?: string;
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function checkForAppUpdate(): Promise<{
  state: UpdateState;
  update: Update | null;
}> {
  if (!isTauriRuntime()) {
    return {
      state: { status: "idle", message: "网页版无需更新" },
      update: null,
    };
  }
  try {
    const update = await check();
    if (!update) {
      return {
        state: { status: "latest", message: "已是最新" },
        update: null,
      };
    }
    return {
      state: {
        status: "available",
        version: update.version,
        message: `新版本 v${update.version}`,
      },
      update,
    };
  } catch (err) {
    return {
      state: {
        status: "error",
        message: err instanceof Error ? err.message : String(err),
      },
      update: null,
    };
  }
}

export async function downloadAndInstallUpdate(
  update: Update,
  onProgress: (percent: number) => void
): Promise<void> {
  let downloaded = 0;
  let total = 0;
  await update.downloadAndInstall((event) => {
    if (event.event === "Started") {
      total = event.data.contentLength ?? 0;
    } else if (event.event === "Progress") {
      downloaded += event.data.chunkLength;
      if (total > 0) {
        onProgress(Math.min(99, Math.round((downloaded / total) * 100)));
      }
    } else if (event.event === "Finished") {
      onProgress(100);
    }
  });
  await relaunch();
}
