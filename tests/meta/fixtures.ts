/**
 * 굴 테스트용 견본. 진짜 콘텐츠는 src/content 에 있다 — 여기 것은 테스트에서만 등록된다.
 * id 는 전부 't.' 로 시작한다.
 */
import {
  Achievements,
  Bosses,
  Cards,
  Characters,
  Lores,
  MetaUpgrades,
  Mutators,
  Skills,
  Weapons,
  defineAchievement,
  defineLore,
  defineMetaUpgrade,
  defineMutator,
} from '@/sim/registry';
import type { BossDef, CardDef, CharacterDef, RunResult, SkillDef, WeaponDef } from '@/sim/types';
import { createMeta } from '@/meta';
import type { Meta, StorageLike } from '@/meta';

// ── 살림 견본 넷 ─────────────────────────────────────────────────────────────

/** 깃털, 다섯 단계, 값이 단계마다 오른다 */
export const HIDE = defineMetaUpgrade({
  id: 't.hide',
  name: { ko: '질긴 가죽' },
  desc: { ko: '체력이 는다.' },
  detail: [{ ko: '단계마다 체력 +5' }],
  icon: { motif: 'hide' },
  maxRank: 5,
  currency: 'feathers',
  cost: (rank) => 30 * (rank + 1),
  mods: (rank) => [{ stat: 'maxHp', add: 5 * rank }],
  at: [0, 0],
});

/** 깃털, 선행 강화가 있다 */
export const CLAW = defineMetaUpgrade({
  id: 't.claw',
  name: { ko: '벼린 발톱' },
  desc: { ko: '피해가 는다.' },
  detail: [{ ko: '단계마다 피해 +3%' }],
  icon: { motif: 'claw' },
  maxRank: 3,
  currency: 'feathers',
  cost: (rank) => [50, 120, 250][rank]!,
  mods: (rank) => [{ stat: 'damage', pct: 0.03 * rank }],
  requires: { id: 't.hide', rank: 2 },
  at: [1, 0],
});

/** 황금알, 한 단계, 특전 */
export const THIRD_EYE = defineMetaUpgrade({
  id: 't.eye',
  name: { ko: '셋째 눈' },
  desc: { ko: '고를 것이 하나 더 보인다.' },
  icon: { motif: 'eye' },
  maxRank: 1,
  currency: 'eggs',
  cost: () => 2,
  perk: 'extraChoice',
  at: [0, 1],
});

/** 깃털, 세 단계, 단계가 붙는 특전 + 보정치 */
export const POUCH = defineMetaUpgrade({
  id: 't.pouch',
  name: { ko: '속주머니' },
  desc: { ko: '패를 들고 떠난다.' },
  detail: [{ ko: '단계마다 1장' }, { ko: '엽전 +2%' }],
  icon: { motif: 'pouch' },
  maxRank: 3,
  currency: 'feathers',
  cost: (rank) => 40 * 2 ** rank,
  mods: (rank) => [{ stat: 'coinGain', pct: 0.02 * rank }],
  perk: 'startCard',
  at: [1, 1],
});

// ── 업적·이야기 조각 ─────────────────────────────────────────────────────────

export const FIRST_WIN = defineAchievement({
  id: 't.firstWin',
  name: { ko: '첫 밤' },
  desc: { ko: '밤을 한 번 지켰다.' },
  goal: { counter: 'wins', gte: 1 },
  reward: { feathers: 50 },
});

export const DEPTH_ZERO = defineAchievement({
  id: 't.depth0',
  name: { ko: '얕은 밤' },
  desc: { ko: '깊이 0 을 이겼다.' },
  goal: { counter: 'max:depthWon', gte: 0 },
  reward: { eggs: 1 },
});

export const HUNDRED = defineAchievement({
  id: 't.hundred',
  name: { ko: '백 마리' },
  desc: { ko: '닭을 100마리 잡았다.' },
  goal: { counter: 'kills', gte: 100 },
  reward: { feathers: 20 },
});

/** 다른 업적의 보상으로 채워지는 업적 */
export const HOARD = defineAchievement({
  id: 't.hoard',
  name: { ko: '깃털 부자' },
  desc: { ko: '깃털을 모두 200개 벌었다.' },
  goal: { counter: 'earned:feathers', gte: 200 },
  reward: { feathers: 5 },
});

export const SHARP_EYES = defineAchievement({
  id: 't.eyes3',
  name: { ko: '밝은 눈' },
  desc: { ko: '밤눈 3단계.' },
  hidden: true,
  goal: { counter: 'max:account', gte: 3 },
});

export const OLD_TALE = defineLore({
  id: 't.tale',
  title: { ko: '닭장 이야기' },
  lines: [{ ko: '닭은 쉰 마리쯤 잡아야 말이 통한다.' }],
  when: { counter: 'kills', gte: 50 },
});

// ── 풀리는 것들 (굴은 id 와 unlock 만 본다) ──────────────────────────────────

const part = <T>(def: Partial<T>): T => def as T;

Characters.define(part<CharacterDef>({ id: 't.jok', weapon: 't.sling', altWeapons: ['t.bow', 't.fan', 't.bell'] }));
Characters.define(part<CharacterDef>({ id: 't.yeou', weapon: 't.bell', unlock: 't.firstWin' }));
Weapons.define(part<WeaponDef>({ id: 't.sling' }));
Weapons.define(part<WeaponDef>({ id: 't.bow', unlock: 't.firstWin' }));
Weapons.define(part<WeaponDef>({ id: 't.fan' }));
Weapons.define(part<WeaponDef>({ id: 't.bell' }));
Skills.define(part<SkillDef>({ id: 't.skill' }));
Cards.define(part<CardDef>({ id: 't.card', unlock: 't.hundred' }));
Bosses.define(part<BossDef>({ id: 't.boss' }));
Bosses.define(part<BossDef>({ id: 't.hidden', unlock: 't.depth0' }));

defineMutator({
  id: 't.whim',
  kind: 'whim',
  name: { ko: '성난 닭' },
  desc: { ko: '닭이 더 아프게 쫀다.' },
  bounty: 0.2,
  apply: (mods) => {
    mods.enemyDamage *= 1.2;
  },
});
defineMutator({
  id: 't.deep1',
  kind: 'depth',
  depth: 1,
  name: { ko: '깊이 1' },
  desc: { ko: '닭이 조금 더 버틴다.' },
  apply: (mods) => {
    mods.enemyHp *= 1.1;
  },
});

export const REGISTERED = { Achievements, Lores, MetaUpgrades, Mutators };

// ── 가짜 저장소·창 ───────────────────────────────────────────────────────────

export class FakeStorage implements StorageLike {
  readonly data = new Map<string, string>();
  /** setItem 이 불린 횟수 (키별) */
  readonly writes = new Map<string, number>();
  /** 켜면 모든 접근이 던진다 (막힌 저장소) */
  broken = false;
  /** 이 길이를 넘는 글은 받지 않는다 (꽉 찬 저장소) */
  quota = Infinity;

  getItem(key: string): string | null {
    if (this.broken) throw new Error('SecurityError');
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    if (this.broken) throw new Error('SecurityError');
    if (value.length > this.quota) throw new Error('QuotaExceededError');
    this.writes.set(key, (this.writes.get(key) ?? 0) + 1);
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    if (this.broken) throw new Error('SecurityError');
    this.data.delete(key);
  }
  count(key: string): number {
    return this.writes.get(key) ?? 0;
  }
}

type Handler = (ev: never) => void;

export class FakePage {
  private readonly handlers = new Map<string, Array<(ev: unknown) => void>>();
  visibilityState = 'visible';
  readonly window: { addEventListener(type: string, fn: Handler): void };
  readonly document: { addEventListener(type: string, fn: Handler): void; readonly visibilityState: string };

  constructor() {
    const on = (type: string, fn: Handler): void => {
      const list = this.handlers.get(type) ?? [];
      list.push(fn as (ev: unknown) => void);
      this.handlers.set(type, list);
    };
    const state = (): string => this.visibilityState;
    this.window = { addEventListener: on };
    this.document = {
      addEventListener: on,
      get visibilityState() {
        return state();
      },
    };
  }

  fire(type: string, ev: unknown = {}): void {
    for (const fn of this.handlers.get(type) ?? []) fn(ev);
  }

  /** 탭이 가려졌다 */
  hide(): void {
    this.visibilityState = 'hidden';
    this.fire('visibilitychange');
  }
}

export interface Rig {
  meta: Meta;
  storage: FakeStorage;
  page: FakePage;
  host: Record<string, unknown>;
}

/** 가짜 저장소에 붙인 굴 하나. load 까지 마친 채로 돌려준다 */
export function rig(opts: { storage?: FakeStorage | null; host?: Record<string, unknown>; load?: boolean } = {}): Rig {
  const storage = opts.storage === undefined ? new FakeStorage() : opts.storage;
  const fakePage = new FakePage();
  const host = opts.host ?? {};
  const meta = createMeta({ storage, page: fakePage, host: () => host });
  if (opts.load !== false) meta.load();
  return { meta, storage: storage ?? new FakeStorage(), page: fakePage, host };
}

// ── 판 결과 ──────────────────────────────────────────────────────────────────

export function result(over: Partial<RunResult> = {}): RunResult {
  return {
    won: false,
    act: 2,
    depth: 0,
    time: 600,
    kills: 120,
    bossKills: [],
    killedBy: null,
    level: 9,
    feathers: 30,
    eggs: 0,
    accountXp: 150,
    counters: {},
    build: {
      charId: 't.jok',
      weapon: { defId: 't.sling', level: 3, awakened: false, cd: 0, charge: 0, shots: 0 },
      skills: [{ defId: 't.skill', level: 2, awakened: false, cd: 0, maxCd: 4 }],
      cards: [{ defId: 't.card', stacks: 2 }],
      sets: [],
    },
    ...over,
  };
}
