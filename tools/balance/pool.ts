/**
 * 일꾼(worker_threads). 기계의 다른 일을 생각해 셋을 넘기지 않는다.
 * 일은 이름(jobs.ts 의 JOBS)과 인자로 보낸다. 결과는 보낸 차례대로 돌려준다 — 누가 먼저 끝내든 표는 같다.
 * 일꾼 0 이면 이 자리(같은 스레드)에서 차례로 돈다(vitest 의 smoke 시험).
 */
import { Worker } from 'node:worker_threads';

export const MAX_THREADS = 3;

interface Pending {
  fn: string;
  args: unknown;
  resolve(v: unknown): void;
  reject(e: unknown): void;
}

export class Pool {
  readonly threads: number;
  private readonly workers: Worker[] = [];
  private readonly idle: Worker[] = [];
  private readonly queue: Pending[] = [];
  private readonly busy = new Map<Worker, Pending>();
  private inline: ((fn: string, args: unknown) => Promise<unknown>) | null = null;

  constructor(threads: number) {
    this.threads = Math.max(0, Math.min(MAX_THREADS, Math.floor(threads)));
  }

  private spawn(): void {
    if (this.workers.length > 0 || this.threads === 0) return;
    for (let i = 0; i < this.threads; i++) {
      const w = new Worker(new URL('./worker.ts', import.meta.url));
      w.on('message', (msg: { ok: boolean; value?: unknown; error?: string }) => {
        const job = this.busy.get(w);
        this.busy.delete(w);
        this.idle.push(w);
        if (job !== undefined) {
          if (msg.ok) job.resolve(msg.value);
          else job.reject(new Error(msg.error));
        }
        this.pump();
      });
      w.on('error', (e) => {
        const job = this.busy.get(w);
        this.busy.delete(w);
        if (job !== undefined) job.reject(e);
      });
      this.workers.push(w);
      this.idle.push(w);
    }
  }

  private pump(): void {
    while (this.idle.length > 0 && this.queue.length > 0) {
      const w = this.idle.shift()!;
      const job = this.queue.shift()!;
      this.busy.set(w, job);
      w.postMessage({ fn: job.fn, args: job.args });
    }
  }

  run<T>(fn: string, args: unknown): Promise<T> {
    if (this.threads === 0) return this.runInline(fn, args) as Promise<T>;
    this.spawn();
    return new Promise<T>((resolve, reject) => {
      this.queue.push({ fn, args, resolve: resolve as (v: unknown) => void, reject });
      this.pump();
    });
  }

  private async runInline(fn: string, args: unknown): Promise<unknown> {
    if (this.inline === null) {
      const { runJob } = await import('./jobs');
      this.inline = runJob;
    }
    // 한 일마다 숨을 돌려 로그가 흘러나오게 한다
    await new Promise((r) => setImmediate(r));
    return this.inline(fn, args);
  }

  /** 여러 일을 나눠 돌리고, 보낸 차례대로 결과를 모은다. 하나 끝날 때마다 done 을 부른다 */
  async map<T>(fn: string, argsList: unknown[], done?: (i: number, v: T) => void): Promise<T[]> {
    const out = new Array<T>(argsList.length);
    await Promise.all(
      argsList.map((a, i) =>
        this.run<T>(fn, a).then((v) => {
          out[i] = v;
          if (done) done(i, v);
        }),
      ),
    );
    return out;
  }

  async close(): Promise<void> {
    await Promise.all(this.workers.map((w) => w.terminate()));
    this.workers.length = 0;
    this.idle.length = 0;
  }
}
