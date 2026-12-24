import { Host } from './host';
/** Talks to the simulation, wherever it runs. */
export class Link {
  private w: Worker | null = null; private host: Host | null = null; private wait = new Map<number, { ok: (r: any) => void; no: (e: Error) => void }>(); private id = 1; on: (m: any) => void = () => {};
  constructor() { try { this.w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }); this.w.onmessage = (e) => this.recv(e.data); this.w.onerror = (e) => { e.preventDefault?.(); if (!this.host) this.local(); }; } catch { this.local(); } }
  private queue: any[] = []; private alive = false;
  private local(): void { this.w = null; this.host = new Host((m) => queueMicrotask(() => this.recv(m))); setInterval(() => this.host!.step(performance.now()), 33); const q = this.queue; this.queue = []; for (const m of q) this.host.handle(m); }
  private recv(m: any): void { this.alive = true; this.queue.length = 0; if (m.t === 'reply') { this.wait.get(m.id)?.ok(m.r); this.wait.delete(m.id); return; } if (m.t === 'error' && m.id && this.wait.has(m.id)) { this.wait.get(m.id)!.no(new Error(m.message)); this.wait.delete(m.id); return; } this.on(m); }
  send(m: any): void { if (this.host) { setTimeout(() => this.host!.handle(m), 0); return; } if (!this.alive) this.queue.push(m); this.w!.postMessage(m); }
  ask<T = any>(m: any): Promise<T> { const id = this.id++; return new Promise((ok, no) => { this.wait.set(id, { ok, no }); this.send({ ...m, id }); }); }
}
