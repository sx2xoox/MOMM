/**
 * 피해 장부. 체력이 준 양이 아니라 "어느 출처(SourceRef)가 얼마를 넣었나"를 적는다.
 *
 *  - 과녁 닭(probe.ts)의 onHurt 가 recordHit 을 부른다. 그 순간 엔진이 치고 있는 타격(world.hitSpecs[hitDepth − 1])의
 *    출처가 곧 그 피해의 출처다. 타격 밖에서 들어온 피해(화상·중독의 틱)는 'status:dot' 으로 적는다.
 *    감전이 튀어 옆 닭에 들어간 피해는 튀게 한 타격의 출처로 적힌다.
 *  - 밤손님 사본(probe.ts guestVariant)의 onHurt 가 recordHurt 를 부른다. 누가(닭 정의 · 우두머리의 무늬) 무엇으로(touch ·
 *    bullet · zone · strike · dawn) 얼마를 넣었나를 적는다.
 */
import type { BossRun } from '@/sim/boss';
import type { SimEnemy } from '@/sim/internal';
import type { World } from '@/sim/world';
import type { Enemy, HurtEvent, WorldView } from '@/sim/types';

export interface Ledger {
  /** 'weapon:saechong' · 'skill:jwibulnori' · 'card:…' · 'set:…' · 'char:…' · 'ally:…' · 'status:dot' · 'env:…' → 피해 */
  dealt: Map<string, number>;
  /** 출처 → 맞힌 수 */
  hits: Map<string, number>;
  /** 과녁에 들어간 피해의 합 */
  total: number;
  /** 과녁 번호 → 받은 피해 */
  perTarget: Map<number, number>;
  /** 한 번에 들어간 가장 큰 피해 */
  maxHit: number;
  /** 과녁의 체력에 잘린 타격 수(한 번에 체력보다 크게 들어간 것. 엔진은 남은 체력까지만 넘겨준다) */
  clamped: number;
  /** 받은 피해: '<닭 id>' 또는 '<우두머리 id>:<무늬 id>' + '/' + 종류 → 피해 */
  hurt: Map<string, number>;
  hurtTotal: number;
}

const books = new WeakMap<object, Ledger>();

export function newLedger(): Ledger {
  return { dealt: new Map(), hits: new Map(), total: 0, perTarget: new Map(), maxHit: 0, clamped: 0, hurt: new Map(), hurtTotal: 0 };
}

/** 이 세계에 장부를 단다(있으면 새로 갈아 끼운다) */
export function attachLedger(world: WorldView): Ledger {
  const l = newLedger();
  books.set(world, l);
  return l;
}

export function ledgerOf(world: WorldView): Ledger | undefined {
  return books.get(world);
}

const add = (m: Map<string, number>, k: string, v: number): void => {
  m.set(k, (m.get(k) ?? 0) + v);
};

export function recordHit(view: WorldView, e: Enemy, damage: number): void {
  const l = books.get(view);
  if (l === undefined || !(damage > 0)) return;
  const w = view as World;
  const spec = w.hitDepth > 0 ? w.hitSpecs[w.hitDepth - 1] : undefined;
  const src = spec?.source;
  const key = src !== undefined ? `${src.kind}:${src.id}` : 'status:dot';
  add(l.dealt, key, damage);
  add(l.hits, key, 1);
  l.total += damage;
  if (damage > l.maxHit) l.maxHit = damage;
  if (damage >= e.maxHp - 1e-6) l.clamped++;
  l.perTarget.set(e.id, (l.perTarget.get(e.id) ?? 0) + damage);
}

/** 닭 하나가 지금 쓰는 공격의 이름. 우두머리는 도는 무늬의 id, 나머지는 닭 id */
export function attackName(view: WorldView, attackerId: number): string {
  if (attackerId < 0) return 'env';
  const e = view.getEnemy(attackerId) as SimEnemy | null;
  if (e === null) return 'gone';
  if (e.boss !== null) {
    const run = (e as unknown as { bossRun: BossRun | null }).bossRun;
    const phase = run?.def.phases[e.boss.phase];
    const pat = run !== null && run !== undefined && run.current >= 0 ? phase?.patterns[run.current]?.id : undefined;
    return `${e.boss.defId}:${pat ?? 'body'}`;
  }
  return e.defId;
}

export function recordHurt(view: WorldView, ev: HurtEvent): void {
  const l = books.get(view);
  if (l === undefined || !(ev.damage > 0)) return;
  add(l.hurt, `${attackName(view, ev.attackerId)}/${ev.kind}`, ev.damage);
  l.hurtTotal += ev.damage;
}

/** 가장 많이 넣은 것 하나 (같으면 이름 순으로 앞의 것) */
export function topOf(m: Map<string, number>): [string, number] | null {
  let best: [string, number] | null = null;
  for (const [k, v] of [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) if (best === null || v > best[1]) best = [k, v];
  return best;
}
