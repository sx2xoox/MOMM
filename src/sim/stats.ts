/**
 * 스탯 묶음. 최종값 = (기본 + Σadd) × (1 + Σpct) × Πmult
 * 출처(source)별로 보정치를 넣고 빼며, 읽을 때는 미리 셈해 둔 값을 돌려준다.
 */
import { BASE_STATS } from './types';
import type { Element, StatId, StatMod, StatSheet } from './types';

export const STAT_IDS = Object.keys(BASE_STATS) as StatId[];

const INDEX: Record<string, number> = Object.create(null);
for (let i = 0; i < STAT_IDS.length; i++) INDEX[STAT_IDS[i]] = i;
const N = STAT_IDS.length;

/** 기운 → 그 기운의 피해 스탯 */
export const ELEMENT_STAT: Readonly<Record<Element, StatId>> = Object.freeze({
  phys: 'dmgPhys',
  fire: 'dmgFire',
  frost: 'dmgFrost',
  shock: 'dmgShock',
  poison: 'dmgPoison',
  shadow: 'dmgShadow',
  moon: 'dmgMoon',
  wind: 'dmgWind',
});

export class Stats implements StatSheet {
  private readonly base = new Float64Array(N);
  private readonly cache = new Float64Array(N);
  private readonly add = new Float64Array(N);
  private readonly pct = new Float64Array(N);
  private readonly mult = new Float64Array(N);
  private readonly sources = new Map<string, StatMod[]>();
  private dirty = true;
  /** 보정치나 기본값이 바뀔 때마다 오른다. 따라 바뀌어야 하는 값(최대 체력 등)의 갱신 신호 */
  rev = 0;

  constructor() {
    for (let i = 0; i < N; i++) this.base[i] = BASE_STATS[STAT_IDS[i]];
  }

  get(id: StatId): number {
    if (this.dirty) this.recompute();
    return this.cache[INDEX[id]];
  }

  setMods(source: string, mods: readonly StatMod[]): void {
    if (mods.length === 0) {
      this.clearMods(source);
      return;
    }
    this.sources.set(source, mods.slice());
    this.touch();
  }

  clearMods(source: string): void {
    if (this.sources.delete(source)) this.touch();
  }

  setBase(id: StatId, value: number): void {
    const i = INDEX[id];
    if (i === undefined) throw new Error(`[stats] 그런 스탯은 없다: ${id}`);
    if (this.base[i] === value) return;
    this.base[i] = value;
    this.touch();
  }

  getBase(id: StatId): number {
    return this.base[INDEX[id]];
  }

  /** 지금 걸려 있는 출처 이름들 (넣은 순서) */
  sourceIds(): string[] {
    return [...this.sources.keys()];
  }

  modsOf(source: string): readonly StatMod[] {
    return this.sources.get(source) ?? [];
  }

  private touch(): void {
    this.dirty = true;
    this.rev++;
  }

  private recompute(): void {
    const { add, pct, mult, base, cache } = this;
    add.fill(0);
    pct.fill(0);
    mult.fill(1);
    for (const mods of this.sources.values()) {
      for (let i = 0; i < mods.length; i++) {
        const m = mods[i];
        const k = INDEX[m.stat];
        if (k === undefined) continue;
        if (m.add !== undefined) add[k] += m.add;
        if (m.pct !== undefined) pct[k] += m.pct;
        if (m.mult !== undefined) mult[k] *= m.mult;
      }
    }
    for (let i = 0; i < N; i++) cache[i] = (base[i] + add[i]) * (1 + pct[i]) * mult[i];
    this.dirty = false;
  }
}
