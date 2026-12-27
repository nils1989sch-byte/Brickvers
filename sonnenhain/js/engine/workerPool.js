// Priority job queue over N module workers. If workers cannot be created (old browser,
// restrictive sandbox) the same jobs run on the main thread, one per time slice.
import * as Jobs from '../gen/jobs.js';

export class WorkerPool {
  constructor(size, seed) {
    this.idle = [];
    this.queue = [];
    this.pending = new Map();
    this.nextId = 1;
    this.inline = false;
    try {
      for (let i = 0; i < size; i++) {
        const w = new Worker(new URL('../gen/worker.js', import.meta.url), { type: 'module' });
        w.onmessage = (e) => this.done(w, e.data);
        w.onerror = (e) => { console.warn('worker failed, falling back to main thread', e.message || e); this.goInline(seed); };
        w.postMessage({ type: 'init', seed });
        this.idle.push(w);
      }
    } catch (e) {
      this.goInline(seed);
    }
  }
  goInline(seed) {
    if (this.inline) return;
    this.inline = true;
    Jobs.init(seed);
    // jobs already handed to a broken worker go back into the queue
    for (const job of this.pending.values()) this.queue.push(job);
    this.pending.clear();
    this.idle = [];
    this.pump();
  }
  // lower priority runs first; the returned promise has cancel()
  run(msg, priority = 0) {
    const id = this.nextId++;
    let resolve;
    const p = new Promise((r) => { resolve = r; });
    const job = { id, msg: { ...msg, id }, priority, resolve, cancelled: false };
    this.queue.push(job);
    p.cancel = () => { job.cancelled = true; };
    p.job = job;
    this.pump();
    return p;
  }
  take() {
    let bi = 0;
    for (let i = 1; i < this.queue.length; i++) if (this.queue[i].priority < this.queue[bi].priority) bi = i;
    return this.queue.splice(bi, 1)[0];
  }
  pump() {
    if (this.inline) {
      if (this.sliceScheduled || !this.queue.length) return;
      this.sliceScheduled = true;
      setTimeout(() => {
        this.sliceScheduled = false;
        const t0 = performance.now();
        // run jobs for at most ~8 ms per slice to keep the frame rate up
        while (this.queue.length && performance.now() - t0 < 8) {
          const job = this.take();
          if (job.cancelled) { job.resolve(null); continue; }
          job.resolve(Jobs.runJob(job.msg).out);
        }
        this.pump();
      }, 0);
      return;
    }
    while (this.idle.length && this.queue.length) {
      const job = this.take();
      if (job.cancelled) { job.resolve(null); continue; }
      const w = this.idle.pop();
      this.pending.set(job.id, job);
      w.postMessage(job.msg);
    }
  }
  done(w, data) {
    const job = this.pending.get(data.id);
    this.pending.delete(data.id);
    if (!this.inline) this.idle.push(w);
    if (job) job.resolve(job.cancelled ? null : data.data);
    this.pump();
  }
  get busy() { return this.queue.length + this.pending.size; }
}
