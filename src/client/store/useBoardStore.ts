import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BoardDocument } from "../../shared/schema.js";

export type SaveState = "saved" | "dirty" | "saving" | "conflict" | "error";

export interface ConflictInfo {
  serverVersion: number;
  serverUpdatedAt: string;
}

const MAX_HISTORY = 50;
const MAX_HISTORY_BYTES = 16 * 1024 * 1024;
const MIN_HISTORY_KEEP = 5;

function estimateBytes(doc: BoardDocument): number {
  try {
    return JSON.stringify(doc).length;
  } catch {
    return 1024;
  }
}

interface BoardHistory {
  past: BoardDocument[];
  pastBytes: number[];
  present: BoardDocument | null;
  future: BoardDocument[];
  futureBytes: number[];
}

export function useBoardStore(boardId: string, branch = "main") {
  const [history, setHistory] = useState<BoardHistory>({
    past: [],
    pastBytes: [],
    present: null,
    future: [],
    futureBytes: [],
  });
  const [version, setVersion] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<ConflictInfo | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const isComposingRef = useRef(false);
  const isDraggingRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);
  const latestDocRef = useRef<BoardDocument | null>(null);
  const latestVersionRef = useRef<number>(1);
  const dirtyRef = useRef(false);
  const sessionKeyRef = useRef(`${boardId}:${branch}`);
  sessionKeyRef.current = `${boardId}:${branch}`;
  const loadSeqRef = useRef(0);
  const scheduleAutosaveRef = useRef<() => void>(() => {});

  latestDocRef.current = history.present;
  latestVersionRef.current = version;

  const loadBoard = useCallback(async (signal?: AbortSignal) => {
    const seq = ++loadSeqRef.current;
    const expectedSession = `${boardId}:${branch}`;
    setLoading(true);
    setLoadError(null);
    setConflict(null);
    try {
      const url =
        branch === "main"
          ? `/api/boards/${encodeURIComponent(boardId)}`
          : `/api/boards/${encodeURIComponent(boardId)}/branches/${encodeURIComponent(branch)}`;
      const res = await fetch(url, { signal });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(body.message || `Failed to load board (${res.status})`);
      }
      const data = (await res.json()) as {
        version: number;
        updatedAt: string;
        document: BoardDocument;
      };
      if (signal?.aborted || seq !== loadSeqRef.current || sessionKeyRef.current !== expectedSession) {
        return;
      }
      setHistory({ past: [], pastBytes: [], present: data.document, future: [], futureBytes: [] });
      setVersion(data.version);
      latestVersionRef.current = data.version;
      setLastSavedAt(data.updatedAt);
      setSaveState("saved");
      setSaveError(null);
      dirtyRef.current = false;
    } catch (err) {
      if (signal?.aborted || seq !== loadSeqRef.current || sessionKeyRef.current !== expectedSession) {
        return;
      }
      setLoadError(err instanceof Error ? err.message : "Failed to load board");
    } finally {
      if (!signal?.aborted && seq === loadSeqRef.current && sessionKeyRef.current === expectedSession) {
        setLoading(false);
      }
    }
  }, [boardId, branch]);

  useEffect(() => {
    const ctrl = new AbortController();
    void loadBoard(ctrl.signal);
    return () => {
      ctrl.abort();
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [loadBoard]);

  const performSave = useCallback(async (): Promise<boolean> => {
    const doc = latestDocRef.current;
    if (!doc || inFlightRef.current || conflict) return false;

    const reqSession = sessionKeyRef.current;
    inFlightRef.current = true;
    setSaveState("saving");
    setSaveError(null);

    const expectedVersion = latestVersionRef.current;
    try {
      const saveUrl =
        branch === "main"
          ? `/api/boards/${encodeURIComponent(boardId)}`
          : `/api/boards/${encodeURIComponent(boardId)}/branches/${encodeURIComponent(branch)}`;
      const res = await fetch(saveUrl, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ expectedVersion, document: doc }),
      });

      if (sessionKeyRef.current !== reqSession) return false;

      if (res.status === 409) {
        const body = (await res.json()) as ConflictInfo & { message?: string };
        setConflict({
          serverVersion: body.serverVersion,
          serverUpdatedAt: body.serverUpdatedAt,
        });
        setSaveState("conflict");
        return false;
      }

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        setSaveError(body.message || `Save failed (${res.status})`);
        setSaveState("error");
        return false;
      }

      const saved = (await res.json()) as { version: number; updatedAt: string };
      setVersion(saved.version);
      latestVersionRef.current = saved.version;
      setLastSavedAt(saved.updatedAt);
      const stillSameDoc = latestDocRef.current === doc;
      dirtyRef.current = !stillSameDoc;
      setSaveState(stillSameDoc ? "saved" : "dirty");
      if (!stillSameDoc) {
        scheduleAutosaveRef.current();
      }
      return true;
    } catch (err) {
      if (sessionKeyRef.current !== reqSession) return false;
      setSaveError(err instanceof Error ? err.message : "Network error while saving");
      setSaveState("error");
      return false;
    } finally {
      inFlightRef.current = false;
    }
  }, [boardId, branch, conflict]);

  const scheduleAutosave = useCallback(() => {
    if (conflict) return;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      if (isComposingRef.current || isDraggingRef.current || !dirtyRef.current) {
        return;
      }
      void performSave();
    }, 1500);
  }, [conflict, performSave]);
  scheduleAutosaveRef.current = scheduleAutosave;

  const commit = useCallback(
    (nextDoc: BoardDocument) => {
      setHistory((prev) => {
        if (!prev.present || prev.present === nextDoc) return prev;
        const past = [...prev.past, prev.present];
        const pastBytes = [...prev.pastBytes, estimateBytes(prev.present)];
        while (past.length > MAX_HISTORY) {
          past.shift();
          pastBytes.shift();
        }
        let total = pastBytes.reduce((sum, n) => sum + n, 0);
        while (total > MAX_HISTORY_BYTES && past.length > MIN_HISTORY_KEEP) {
          total -= pastBytes.shift() ?? 0;
          past.shift();
        }
        return { past, pastBytes, present: nextDoc, future: [], futureBytes: [] };
      });
      dirtyRef.current = true;
      if (!conflict) {
        setSaveState("dirty");
        scheduleAutosave();
      }
    },
    [conflict, scheduleAutosave],
  );

  const undo = useCallback(() => {
    setHistory((prev) => {
      if (prev.past.length === 0 || !prev.present) return prev;
      const previous = prev.past[prev.past.length - 1];
      const nextPast = prev.past.slice(0, -1);
      const nextPastBytes = prev.pastBytes.slice(0, -1);
      const presentBytes = estimateBytes(prev.present);
      dirtyRef.current = true;
      return {
        past: nextPast,
        pastBytes: nextPastBytes,
        present: previous,
        future: [prev.present, ...prev.future].slice(0, MAX_HISTORY),
        futureBytes: [presentBytes, ...prev.futureBytes].slice(0, MAX_HISTORY),
      };
    });
    if (!conflict) {
      setSaveState("dirty");
      scheduleAutosave();
    }
  }, [conflict, scheduleAutosave]);

  const redo = useCallback(() => {
    setHistory((prev) => {
      if (prev.future.length === 0 || !prev.present) return prev;
      const next = prev.future[0];
      const nextFuture = prev.future.slice(1);
      const nextFutureBytes = prev.futureBytes.slice(1);
      const past = [...prev.past, prev.present];
      const pastBytes = [...prev.pastBytes, estimateBytes(prev.present)];
      while (past.length > MAX_HISTORY) {
        past.shift();
        pastBytes.shift();
      }
      dirtyRef.current = true;
      return {
        past,
        pastBytes,
        present: next,
        future: nextFuture,
        futureBytes: nextFutureBytes,
      };
    });
    if (!conflict) {
      setSaveState("dirty");
      scheduleAutosave();
    }
  }, [conflict, scheduleAutosave]);

  const setComposing = useCallback(
    (composing: boolean) => {
      isComposingRef.current = composing;
      if (!composing && dirtyRef.current && !conflict) {
        scheduleAutosaveRef.current();
      }
    },
    [conflict],
  );

  const setDragging = useCallback(
    (dragging: boolean) => {
      isDraggingRef.current = dragging;
      if (!dragging && dirtyRef.current && !conflict) {
        scheduleAutosaveRef.current();
      }
    },
    [conflict],
  );

  const downloadMyCopyJson = useCallback(() => {
    const doc = latestDocRef.current;
    if (!doc) return;
    const blob = new Blob([JSON.stringify(doc, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${doc.title.replace(/[^a-zA-Z0-9_-]+/g, "-") || "frameboard"}-copy.frameboard.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, []);

  const saveAsNewBoard = useCallback(async (): Promise<string | null> => {
    const doc = latestDocRef.current;
    if (!doc) return null;
    const res = await fetch("/api/boards/import", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        titleOverride: `${doc.title} (Copy)`,
        document: doc,
      }),
    });
    if (!res.ok) return null;
    const created = (await res.json()) as { id: string };
    return created.id;
  }, []);

  const applyExternalVersion = useCallback(
    (nextVersion: number, updatedAt?: string, timerPatch?: BoardDocument["timer"]) => {
      setVersion(nextVersion);
      latestVersionRef.current = nextVersion;
      if (updatedAt) setLastSavedAt(updatedAt);
      if (timerPatch !== undefined) {
        setHistory((prev) =>
          prev.present
            ? { ...prev, present: { ...prev.present, timer: timerPatch } }
            : prev,
        );
      }
      if (dirtyRef.current && !conflict) {
        setSaveState("dirty");
        scheduleAutosaveRef.current();
      } else if (!dirtyRef.current) {
        setSaveState("saved");
      }
    },
    [conflict],
  );

  const reloadLatest = useCallback(async () => {
    await loadBoard();
  }, [loadBoard]);

  return useMemo(
    () => ({
      doc: history.present,
      version,
      canUndo: history.past.length > 0,
      canRedo: history.future.length > 0,
      loading,
      loadError,
      saveState,
      saveError,
      conflict,
      lastSavedAt,
      commit,
      undo,
      redo,
      saveNow: performSave,
      reloadLatest,
      applyExternalVersion,
      setComposing,
      setDragging,
      downloadMyCopyJson,
      saveAsNewBoard,
      isComposingRef,
    }),
    [
      applyExternalVersion,
      commit,
      conflict,
      downloadMyCopyJson,
      history.future.length,
      history.past.length,
      history.present,
      lastSavedAt,
      loadError,
      loading,
      performSave,
      redo,
      reloadLatest,
      saveAsNewBoard,
      saveError,
      saveState,
      setComposing,
      setDragging,
      undo,
      version,
    ],
  );
}
