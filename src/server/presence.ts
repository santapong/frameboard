import { z } from "zod";

export const PresenceActorKindSchema = z.enum(["human", "mcp", "browser"]);
export type PresenceActorKind = z.infer<typeof PresenceActorKindSchema>;

export const PresenceUpdateSchema = z.object({
  peerId: z.string().min(1).max(80),
  actor: z.string().min(1).max(60),
  kind: PresenceActorKindSchema.default("human"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  cursor: z
    .object({
      x: z.number().finite().min(-1e6).max(1e6),
      y: z.number().finite().min(-1e6).max(1e6),
    })
    .nullable()
    .optional(),
  focusFrameId: z.string().min(1).max(120).nullable().optional(),
  focusNodeId: z.string().min(1).max(120).nullable().optional(),
  activity: z.string().max(120).nullable().optional(),
});

export interface PresencePeer {
  peerId: string;
  actor: string;
  kind: PresenceActorKind;
  color: string;
  cursor: { x: number; y: number } | null;
  focusFrameId: string | null;
  focusNodeId: string | null;
  activity: string | null;
  updatedAt: number;
}

const DEFAULT_PALETTE = [
  "#2563EB",
  "#7C3AED",
  "#059669",
  "#D97706",
  "#DC2626",
  "#0891B2",
  "#DB2777",
];

function pickColor(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return DEFAULT_PALETTE[h % DEFAULT_PALETTE.length];
}

const TTL_MS = 15_000;
const MAX_PEERS_PER_BOARD = 100;

export interface BoardLiveEvent {
  type: "proposal.created" | "proposal.resolved" | "board.updated";
  proposalId?: string;
  actor?: string;
  summary?: string;
  status?: "applied" | "rejected";
  version?: number;
  at: string;
}

type Listener = (peers: PresencePeer[]) => void;
type EventListener = (event: BoardLiveEvent) => void;

/**
 * Ephemeral in-memory presence hub (zero SQLite writes).
 * Tracks humans, MCP focus beacons (no fake cursor), and browser-use live cursors.
 */
export class PresenceHub {
  private readonly boards = new Map<string, Map<string, PresencePeer>>();
  private readonly listeners = new Map<string, Set<Listener>>();
  private readonly eventListeners = new Map<string, Set<EventListener>>();
  private readonly closeHooks = new Set<() => void>();
  private readonly timer: ReturnType<typeof setInterval>;
  private closed = false;

  constructor() {
    this.timer = setInterval(() => this.pruneExpired(), 5000);
    // Allow Node process / test runner to exit cleanly without waiting on this timer.
    this.timer.unref?.();
  }

  onClose(fn: () => void): () => void {
    this.closeHooks.add(fn);
    return () => {
      this.closeHooks.delete(fn);
    };
  }

  hasClosed(): boolean {
    return this.closed;
  }

  close(): void {
    this.closed = true;
    clearInterval(this.timer);
    for (const hook of [...this.closeHooks]) {
      try {
        hook();
      } catch {
        // Ignore teardown errors during shutdown.
      }
    }
    this.closeHooks.clear();
    this.boards.clear();
    this.listeners.clear();
    this.eventListeners.clear();
  }

  subscribeEvents(boardId: string, fn: EventListener): () => void {
    let set = this.eventListeners.get(boardId);
    if (!set) {
      set = new Set();
      this.eventListeners.set(boardId, set);
    }
    set.add(fn);
    return () => {
      set?.delete(fn);
      if (set && set.size === 0) this.eventListeners.delete(boardId);
    };
  }

  emitBoardEvent(boardId: string, event: BoardLiveEvent): void {
    const set = this.eventListeners.get(boardId);
    if (!set) return;
    for (const fn of set) {
      try {
        fn(event);
      } catch {
        // Ignore broken listener during stream teardown.
      }
    }
  }

  upsert(
    boardId: string,
    input: z.infer<typeof PresenceUpdateSchema>,
  ): PresencePeer[] {
    let room = this.boards.get(boardId);
    if (!room) {
      room = new Map();
      this.boards.set(boardId, room);
    }

    const existing = room.get(input.peerId);
    if (!existing && room.size >= MAX_PEERS_PER_BOARD) {
      // Drop the oldest peer to enforce bounded memory.
      let oldestKey: string | null = null;
      let oldestAt = Infinity;
      for (const [k, v] of room.entries()) {
        if (v.updatedAt < oldestAt) {
          oldestAt = v.updatedAt;
          oldestKey = k;
        }
      }
      if (oldestKey) room.delete(oldestKey);
    }

    const peer: PresencePeer = {
      peerId: input.peerId,
      actor: input.actor.trim(),
      kind: input.kind,
      color: input.color ?? existing?.color ?? pickColor(`${input.kind}:${input.actor}`),
      cursor:
        input.kind === "mcp"
          ? null
          : input.cursor !== undefined
            ? input.cursor
            : existing?.cursor ?? null,
      focusFrameId:
        input.focusFrameId !== undefined ? input.focusFrameId : existing?.focusFrameId ?? null,
      focusNodeId:
        input.focusNodeId !== undefined ? input.focusNodeId : existing?.focusNodeId ?? null,
      activity: input.activity !== undefined ? input.activity : existing?.activity ?? null,
      updatedAt: Date.now(),
    };
    room.set(peer.peerId, peer);
    const snapshot = this.snapshot(boardId);
    this.emit(boardId, snapshot);
    return snapshot;
  }

  emitMcpActivity(
    boardId: string,
    actor: string,
    activity: string,
    opts: { focusFrameId?: string | null; focusNodeId?: string | null } = {},
  ): void {
    const cleanActor = actor.trim().slice(0, 60);
    if (!cleanActor) return;
    this.upsert(boardId, {
      peerId: `mcp:${cleanActor}`,
      actor: cleanActor,
      kind: "mcp",
      cursor: null,
      focusFrameId: opts.focusFrameId ?? null,
      focusNodeId: opts.focusNodeId ?? null,
      activity: activity.slice(0, 120),
    });
  }

  remove(boardId: string, peerId: string): void {
    const room = this.boards.get(boardId);
    if (!room || !room.delete(peerId)) return;
    if (room.size === 0) this.boards.delete(boardId);
    this.emit(boardId, this.snapshot(boardId));
  }

  snapshot(boardId: string): PresencePeer[] {
    const room = this.boards.get(boardId);
    if (!room) return [];
    const now = Date.now();
    const alive: PresencePeer[] = [];
    for (const [k, p] of room.entries()) {
      if (now - p.updatedAt > TTL_MS) room.delete(k);
      else alive.push(p);
    }
    if (room.size === 0) this.boards.delete(boardId);
    return alive.sort((a, b) => a.actor.localeCompare(b.actor));
  }

  subscribe(boardId: string, fn: Listener): () => void {
    let set = this.listeners.get(boardId);
    if (!set) {
      set = new Set();
      this.listeners.set(boardId, set);
    }
    set.add(fn);
    return () => {
      set?.delete(fn);
      if (set && set.size === 0) this.listeners.delete(boardId);
    };
  }

  private emit(boardId: string, snapshot: PresencePeer[]): void {
    const set = this.listeners.get(boardId);
    if (!set) return;
    for (const fn of set) {
      try {
        fn(snapshot);
      } catch {
        // Ignore broken listener during stream teardown.
      }
    }
  }

  private pruneExpired(): void {
    const now = Date.now();
    for (const [boardId, room] of this.boards.entries()) {
      let removed = false;
      for (const [k, p] of room.entries()) {
        if (now - p.updatedAt > TTL_MS) {
          room.delete(k);
          removed = true;
        }
      }
      if (removed) {
        if (room.size === 0) this.boards.delete(boardId);
        this.emit(boardId, this.snapshot(boardId));
      }
    }
  }
}
