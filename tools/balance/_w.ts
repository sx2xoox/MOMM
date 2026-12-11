import { Worker, isMainThread, parentPort } from 'node:worker_threads';
if (isMainThread) {
  const w = new Worker(new URL(import.meta.url));
  w.on('message', (m) => { console.log('main got', m); w.terminate(); });
  w.on('error', (e) => console.error('err', e));
} else {
  const { loadContent } = await import('./content');
  await loadContent();
  const { Weapons } = await import('@/sim/registry');
  parentPort!.postMessage(Weapons.ids().length);
}
