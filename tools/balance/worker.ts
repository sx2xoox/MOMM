/** 일꾼 하나. 콘텐츠와 저울의 정의를 읽은 뒤 이름으로 온 일을 한다(jobs.ts) */
import { parentPort } from 'node:worker_threads';
import { runJob } from './jobs';

const port = parentPort;
if (port === null) throw new Error('[balance] worker.ts 는 일꾼으로만 돈다');

port.on('message', (msg: { fn: string; args: unknown }) => {
  runJob(msg.fn, msg.args).then(
    (value) => port.postMessage({ ok: true, value }),
    (e: unknown) => port.postMessage({ ok: false, error: e instanceof Error ? `${e.message}\n${e.stack ?? ''}` : String(e) }),
  );
});
