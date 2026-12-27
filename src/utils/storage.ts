import { invoke, isTauri } from "@tauri-apps/api/core";
import type { SolderBoxStore } from "../types";
import { INITIAL_STORE } from "../data/seedData";

const LOCAL_KEY = "solderbox_store_v1";
type RawStore = { data: SolderBoxStore | null; revision: string };
export type Snapshot = { data: SolderBoxStore; revision: string };

export function migrateStore(parsed: SolderBoxStore): SolderBoxStore {
  if (
    !Number.isInteger(parsed?.version) ||
    parsed.version < 5 || parsed.version > 8 ||
    !Array.isArray(parsed.components) || !Array.isArray(parsed.gear)
  ) {
    throw new Error("库存格式或版本不匹配，未覆盖原文件");
  }
  if (parsed.version === 8) return parsed;
  const ids = new Set(parsed.gear.map((g) => g.id));
  return {
    ...INITIAL_STORE,
    ...parsed,
    theme: parsed.theme || "auto",
    gear: [...parsed.gear, ...INITIAL_STORE.gear.filter((g) => !ids.has(g.id))],
    version: 8,
  };
}

export async function storePath(): Promise<string> {
  return isTauri() ? invoke<string>("get_store_path") : "Browser LocalStorage";
}

async function read(): Promise<RawStore> {
  if (isTauri()) return invoke<RawStore>("load_store");
  const raw = localStorage.getItem(LOCAL_KEY);
  return { data: raw === null ? null : JSON.parse(raw), revision: raw ?? "missing" };
}

export async function saveStore(data: SolderBoxStore, revision: string): Promise<Snapshot> {
  const payload = { ...data, updatedAt: new Date().toISOString().slice(0, 19).replace("T", " ") };
  if (isTauri()) {
    const saved = await invoke<{ revision: string }>("save_store", { data: payload, revision });
    return { data: payload, revision: saved.revision };
  }
  if ((localStorage.getItem(LOCAL_KEY) ?? "missing") !== revision) {
    throw new Error("其他标签页已修改库存，请重新载入");
  }
  const raw = JSON.stringify(payload);
  localStorage.setItem(LOCAL_KEY, raw);
  return { data: payload, revision: raw };
}

// Only a first launch or migration may initialize data. Polling never writes.
export async function loadStore(initial = false): Promise<Snapshot> {
  const { data, revision } = await read();
  if (!initial && !data) throw new Error("未找到库存文件，请检查数据目录");
  const next = data === null ? INITIAL_STORE : migrateStore(data);
  if (next === data) return { data: next, revision };
  if (!initial || (data === null && revision !== "missing")) throw new Error("库存文件格式发生变化");
  try {
    return await saveStore(next, revision);
  } catch (error) {
    // Another window (or a second development-mode mount) may initialize first.
    if (String(error).includes("CONFLICT")) return loadStore();
    throw error;
  }
}
