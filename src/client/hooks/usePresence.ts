import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export type PeerKind = "human" | "mcp" | "browser";

export interface BoardLiveEvent {
  type: "proposal.created" | "proposal.resolved" | "board.updated";
  proposalId?: string;
  actor?: string;
  summary?: string;
  status?: "applied" | "rejected";
  version?: number;
  at: string;
}

export interface RemotePeer {
  peerId: string;
  actor: string;
  kind: PeerKind;
  color: string;
  cursor: { x: number; y: number } | null;
  focusFrameId: string | null;
  focusNodeId: string | null;
  activity: string | null;
  updatedAt: number;
}

function getOrCreatePeerIdentity(): { peerId: string; actor: string; kind: PeerKind } {
  const params = new URLSearchParams(window.location.search);
  const urlAgent = params.get("agent")?.trim();
  if (urlAgent) {
    return { peerId: `browser:${urlAgent}`, actor: urlAgent.slice(0, 40), kind: "browser" };
  }
  const storedId = window.sessionStorage.getItem("fb_peer_id");
  const peerId = storedId || `human:${crypto.randomUUID().slice(0, 8)}`;
  if (!storedId) window.sessionStorage.setItem("fb_peer_id", peerId);
  const storedName = window.sessionStorage.getItem("fb_actor_name");
  return { peerId, actor: storedName || "You", kind: "human" };
}

/**
 * Connects to Frameboard's ephemeral SSE presence stream (Hono streamSSE).
 * Browser-use agents automatically get a named bot identity & live cursor
 * via `?agent=<name>`. MCP agents appear as focus-ring avatars with no fake cursor.
 */
export function usePresence(
  boardId: string,
  enabled: boolean,
  onBoardEvent?: (event: BoardLiveEvent) => void,
) {
  const identity = useMemo(() => getOrCreatePeerIdentity(), []);
  const [peers, setPeers] = useState<RemotePeer[]>([]);
  const lastSendRef = useRef(0);
  const lastRemoteSigRef = useRef("[]");
  const onBoardEventRef = useRef(onBoardEvent);
  onBoardEventRef.current = onBoardEvent;
  const focusRef = useRef<{ frameId: string | null; nodeId: string | null }>({
    frameId: null,
    nodeId: null,
  });

  const sendUpdate = useCallback(
    (patch: {
      cursor?: { x: number; y: number } | (() => { x: number; y: number }) | null;
      focusFrameId?: string | null;
      focusNodeId?: string | null;
      activity?: string | null;
    }, force = false) => {
      if (!enabled || (document.hidden && !force)) return;
      if (patch.focusFrameId !== undefined) focusRef.current.frameId = patch.focusFrameId;
      if (patch.focusNodeId !== undefined) focusRef.current.nodeId = patch.focusNodeId;
      const now = Date.now();
      if (!force && now - lastSendRef.current < 160) return; // ~6 Hz throttle
      lastSendRef.current = now;
      const cursorVal = typeof patch.cursor === "function" ? patch.cursor() : patch.cursor;

      void fetch(`/api/boards/${encodeURIComponent(boardId)}/presence`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          peerId: identity.peerId,
          actor: identity.actor,
          kind: identity.kind,
          cursor: cursorVal,
          focusFrameId: focusRef.current.frameId,
          focusNodeId: focusRef.current.nodeId,
          activity: patch.activity ?? (identity.kind === "browser" ? "Viewing board" : null),
        }),
      }).catch(() => undefined);
    },
    [boardId, enabled, identity],
  );

  useEffect(() => {
    if (!enabled) {
      setPeers([]);
      lastRemoteSigRef.current = "[]";
      return;
    }
    let disposed = false;
    let retryCount = 0;
    let es: EventSource | null = null;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (disposed) return;
      es = new EventSource(
        `/api/boards/${encodeURIComponent(boardId)}/presence/stream?peerId=${encodeURIComponent(identity.peerId)}`,
      );
      es.onopen = () => {
        retryCount = 0;
      };
      es.addEventListener("presence", (ev) => {
        try {
          const payload = JSON.parse((ev as MessageEvent).data) as { peers: RemotePeer[] };
          const all = payload.peers ?? [];
          const remote = all.filter((p) => p.peerId !== identity.peerId);
          const sig = JSON.stringify(
            remote.map((p) => [p.peerId, p.actor, p.kind, p.color, p.cursor, p.focusFrameId, p.focusNodeId, p.activity]),
          );
          if (sig !== lastRemoteSigRef.current) {
            lastRemoteSigRef.current = sig;
            setPeers(all);
          }
        } catch {
          // Ignore malformed frame.
        }
      });
      es.addEventListener("board_event", (ev) => {
        try {
          const payload = JSON.parse((ev as MessageEvent).data) as BoardLiveEvent;
          onBoardEventRef.current?.(payload);
        } catch {
          // Ignore malformed event.
        }
      });
      es.onerror = () => {
        es?.close();
        es = null;
        if (disposed || retryCount >= 6) return;
        const delay = Math.min(1000 * 2 ** retryCount, 30_000);
        retryCount += 1;
        reconnectTimer = window.setTimeout(connect, delay);
      };
    };

    connect();
    sendUpdate({}, true);
    const heartbeat = window.setInterval(() => {
      if (!document.hidden && retryCount < 6) sendUpdate({}, true);
    }, 8000);
    return () => {
      disposed = true;
      window.clearInterval(heartbeat);
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      es?.close();
      lastRemoteSigRef.current = "[]";
      setPeers([]);
    };
  }, [boardId, enabled, identity.peerId, sendUpdate]);

  const remotePeers = useMemo(
    () => peers.filter((p) => p.peerId !== identity.peerId),
    [identity.peerId, peers],
  );

  const focusedFrameIds = useMemo(() => {
    const m = new Map<string, RemotePeer>();
    for (const p of remotePeers) {
      if (p.focusFrameId) m.set(p.focusFrameId, p);
    }
    return m;
  }, [remotePeers]);

  return {
    identity,
    peers,
    remotePeers,
    focusedFrameIds,
    sendUpdate,
  };
}
