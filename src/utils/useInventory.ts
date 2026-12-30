import { useEffect, useRef, useState, type SetStateAction } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { INITIAL_STORE } from "../data/seedData";
import type { SolderBoxStore } from "../types";
import { loadStore, saveStore, storePath, type Snapshot } from "./storage";

export function useInventory() {
  const [store, render] = useState(INITIAL_STORE);
  const [dataPath, setPath] = useState("");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const base = useRef<Snapshot | null>(null);
  const draft = useRef<SolderBoxStore | null>(null);
  const saving = useRef(false);

  // Serialize desktop edits. If another edit arrives in flight, save it against
  // the revision just committed rather than the one it started with.
  async function flush() {
    if (saving.current || !base.current) return;
    saving.current = true;
    try {
      while (draft.current) {
        const next = draft.current;
        base.current = await saveStore(next, base.current.revision);
        if (draft.current === next) {
          draft.current = null;
          render(base.current.data);
          setPending(false);
        }
      }
      setError("");
    } catch (e) {
      // Keep the local draft visible/exportable. Never retry a stale full-store write.
      setError(String(e));
    } finally {
      saving.current = false;
    }
  }

  function setStore(change: SetStateAction<SolderBoxStore>) {
    if (!base.current) return;
    const current = draft.current ?? base.current.data;
    draft.current = typeof change === "function" ? change(current) : change;
    render(draft.current);
    setPending(true);
    if (!error) void flush();
  }

  useEffect(() => {
    let disposed = false;
    let reading = false;
    async function sync(initial = false) {
      if (disposed || reading || draft.current || (!initial && !base.current)) return;
      const previous = base.current;
      reading = true;
      try {
        if (initial) setPath(await storePath());
        const snapshot = await loadStore(initial);
        // An edit can start and even finish while the read is pending.
        if (disposed || draft.current || previous !== base.current) return;
        if (snapshot.revision !== previous?.revision) {
          base.current = snapshot;
          render(snapshot.data);
        }
        setReady(true);
        setError("");
      } catch (e) {
        if (!disposed && !draft.current && previous === base.current) setError(String(e));
      } finally {
        reading = false;
      }
    }
    void sync(true);
    const refresh = () => { if (!document.hidden) void sync(); };
    const timer = isTauri() ? window.setInterval(refresh, 1800) : undefined;
    window.addEventListener("focus", refresh);
    window.addEventListener("solderbox-refresh", refresh);
    window.addEventListener("storage", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      disposed = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("solderbox-refresh", refresh);
      window.removeEventListener("storage", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  return { store, setStore, dataPath, ready, pending, error, retry: flush, revision:base.current?.revision ?? "" };
}
