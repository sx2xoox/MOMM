import { loadContent } from './content';
import { registerProbes } from './probe';
await loadContent();
registerProbes();
const { dummyFight } = await import('./arena');
const t0 = performance.now();
for (const lv of [1, 5]) {
  for (const range of [120, 300]) {
    const r = dummyFight({ weapon: { id: 'saechong', level: lv }, targets: 1, range, fire: { kind: 'hold' }, seconds: 12, noCrit: true });
    console.log('saechong', lv, range, r.dps.toFixed(2), [...r.ledger.dealt.entries()]);
  }
}
const r8 = dummyFight({ weapon: { id: 'saechong', level: 1 }, targets: 8, range: 200, fire: { kind: 'hold' }, seconds: 12, noCrit: true });
console.log('crowd', r8.dps.toFixed(2));
const h = dummyFight({ weapon: { id: 'hwal', level: 1 }, targets: 1, range: 300, fire: { kind: 'charge' }, seconds: 12, noCrit: true });
console.log('hwal charge', h.dps.toFixed(2));
console.log('ms', (performance.now() - t0).toFixed(0), 'per fight', ((performance.now() - t0) / 6).toFixed(0));
