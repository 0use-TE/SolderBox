import { invoke } from "@tauri-apps/api/core";
import { SolderBoxStore } from "../types";
import { INITIAL_STORE } from "../data/seedData";

const LOCAL_KEY = "solderbox_store_v1";

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function migrateStore(parsed: SolderBoxStore): SolderBoxStore {
  if (parsed.version === 8) return parsed;
  const existingGearIds = new Set((parsed.gear || []).map((g) => g.id));
  const mergedGear = [
    ...(parsed.gear || []),
    ...INITIAL_STORE.gear.filter((g) => !existingGearIds.has(g.id)),
  ];
  return {
    ...INITIAL_STORE,
    theme: parsed.theme || "auto",
    components: Array.isArray(parsed.components) && parsed.components.length > 0 ? parsed.components : INITIAL_STORE.components,
    gear: mergedGear,
    version: 8,
  };
}

export async function loadStore(): Promise<{ store: SolderBoxStore; path: string }> {
  if (isTauriRuntime()) {
    try {
      const path = await invoke<string>("get_store_path");
      const raw = await invoke<string | null>("load_store");
      if (raw) {
        const parsed = JSON.parse(raw) as SolderBoxStore;
        if (parsed && parsed.version >= 5 && Array.isArray(parsed.components) && Array.isArray(parsed.gear)) {
          const migrated = migrateStore(parsed);
          if (migrated.version !== parsed.version) {
            await invoke<string>("save_store", { data: JSON.stringify(migrated, null, 2) });
          }
          return { store: migrated, path };
        }
      }
      await invoke<string>("save_store", { data: JSON.stringify(INITIAL_STORE, null, 2) });
      return { store: INITIAL_STORE, path };
    } catch (err) {
      console.error("Tauri load_store failed, falling back to localStorage:", err);
    }
  }

  const cached = localStorage.getItem(LOCAL_KEY);
  if (cached) {
    try {
      const parsed = JSON.parse(cached) as SolderBoxStore;
      if (parsed && parsed.version >= 5 && Array.isArray(parsed.components)) {
        const migrated = migrateStore(parsed);
        localStorage.setItem(LOCAL_KEY, JSON.stringify(migrated));
        return { store: migrated, path: "Browser LocalStorage" };
      }
    } catch {
      // ignore corrupted cache
    }
  }
  localStorage.setItem(LOCAL_KEY, JSON.stringify(INITIAL_STORE));
  return { store: INITIAL_STORE, path: "Browser LocalStorage" };
}

export async function saveStore(store: SolderBoxStore): Promise<string> {
  const payload = JSON.stringify(
    { ...store, updatedAt: new Date().toISOString().slice(0, 19).replace("T", " ") },
    null,
    2
  );
  if (isTauriRuntime()) {
    return await invoke<string>("save_store", { data: payload });
  }
  localStorage.setItem(LOCAL_KEY, payload);
  return "Browser LocalStorage";
}
