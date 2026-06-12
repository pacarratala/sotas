import { supabase } from "@/integrations/supabase/client";

/**
 * Offline mutation queue for Supabase writes.
 *
 * - Mutations are stored in localStorage so they survive reloads.
 * - When the browser is offline, mutations are enqueued and resolved
 *   optimistically (the caller still gets `{ error: null }`).
 * - When the browser comes back online, queued mutations are flushed
 *   in FIFO order with exponential backoff on failure.
 */

export type QueuedOp =
  | { kind: "insert"; table: string; values: Record<string, unknown> }
  | { kind: "update"; table: string; values: Record<string, unknown>; eq: { column: string; value: unknown } }
  | { kind: "delete"; table: string; eq: { column: string; value: unknown } };

interface QueueEntry {
  id: string;
  op: QueuedOp;
  attempts: number;
  enqueuedAt: number;
}

const STORAGE_KEY = "lovable.offline-queue.v1";
const MAX_ATTEMPTS = 8;

type Listener = (state: { online: boolean; pending: number; flushing: boolean }) => void;

class OfflineQueue {
  private queue: QueueEntry[] = [];
  private listeners = new Set<Listener>();
  private flushing = false;
  private flushTimer: number | null = null;
  private online = typeof navigator !== "undefined" ? navigator.onLine : true;

  constructor() {
    if (typeof window === "undefined") return;
    this.load();
    window.addEventListener("online", this.handleOnline);
    window.addEventListener("offline", this.handleOffline);
    // Try to flush anything pending on boot
    if (this.online && this.queue.length > 0) {
      this.scheduleFlush(50);
    }
  }

  private handleOnline = () => {
    this.online = true;
    this.emit();
    this.scheduleFlush(50);
  };

  private handleOffline = () => {
    this.online = false;
    this.emit();
  };

  private load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) this.queue = JSON.parse(raw) as QueueEntry[];
    } catch {
      this.queue = [];
    }
  }

  private persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.queue));
    } catch {
      // Quota exceeded or storage unavailable — best effort
    }
  }

  private emit() {
    const snapshot = { online: this.online, pending: this.queue.length, flushing: this.flushing };
    this.listeners.forEach((l) => l(snapshot));
  }

  subscribe(listener: Listener) {
    this.listeners.add(listener);
    listener({ online: this.online, pending: this.queue.length, flushing: this.flushing });
    return () => {
      this.listeners.delete(listener);
    };
  }

  isOnline() {
    return this.online;
  }

  enqueue(op: QueuedOp) {
    const entry: QueueEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      op,
      attempts: 0,
      enqueuedAt: Date.now(),
    };
    this.queue.push(entry);
    this.persist();
    this.emit();
    if (this.online) this.scheduleFlush(0);
  }

  private scheduleFlush(delayMs: number) {
    if (this.flushTimer) window.clearTimeout(this.flushTimer);
    this.flushTimer = window.setTimeout(() => {
      this.flushTimer = null;
      this.flush();
    }, delayMs);
  }

  private async runOnce(op: QueuedOp): Promise<{ error: { message: string } | null }> {
    if (op.kind === "insert") {
      return await supabase.from(op.table as never).insert(op.values as never);
    }
    if (op.kind === "update") {
      return await supabase
        .from(op.table as never)
        .update(op.values as never)
        .eq(op.eq.column, op.eq.value);
    }
    return await supabase
      .from(op.table as never)
      .delete()
      .eq(op.eq.column, op.eq.value);
  }

  private async flush() {
    if (this.flushing || !this.online) return;
    if (this.queue.length === 0) return;

    this.flushing = true;
    this.emit();

    while (this.queue.length > 0 && this.online) {
      const entry = this.queue[0];
      try {
        const { error } = await this.runOnce(entry.op);
        if (error) throw new Error(error.message);
        // Success — drop from queue
        this.queue.shift();
        this.persist();
        this.emit();
      } catch (err) {
        entry.attempts += 1;
        if (entry.attempts >= MAX_ATTEMPTS) {
          // Give up on this entry to avoid blocking the queue forever
          console.error(
            "Offline queue: dropping mutation after max attempts",
            entry.op,
            err
          );
          this.queue.shift();
          this.persist();
          this.emit();
          continue;
        }
        this.persist();
        const backoff = Math.min(30_000, 500 * 2 ** (entry.attempts - 1));
        this.flushing = false;
        this.emit();
        this.scheduleFlush(backoff);
        return;
      }
    }

    this.flushing = false;
    this.emit();
  }
}

export const offlineQueue = new OfflineQueue();
