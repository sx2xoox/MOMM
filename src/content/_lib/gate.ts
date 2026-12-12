/**
 * 콘텐츠의 문지기. 정의가 지켜야 하는 것을 전부 검사해 문제를 절마다 모아 돌려준다.
 * 글 길이(DESIGN.md 4장) · 쓰지 않는 말(3·4장) · 이모지 · 가리키는 id 가 실제로 있는가 · 도안 · 리그 · 소리 · 인장 글자 ·
 * 특전 · 깃발 · 카운터 이름 · 전조 최소 시간 · 꼴(단계 4줄, 끗 · 급, 우두머리 단계).
 *
 * 쓰는 법 (tests/content/rules.test.ts 가 등록된 콘텐츠 전부에, tests/content/gate.test.ts 가 시험용 정의에 돌린다):
 *   const report = checkContent(registeredContent(), env);   // env 는 tests/content/_gate.ts 의 gateEnv()
 *   report['패']  →  ['[패 foo] name 가 12자다 (최대 10자): "…"', …]
 *
 * 문제 한 줄의 꼴은 "[종류 id] 무엇이 어떻게 틀렸는가", 소스에서 찾은 것은 "[파일:줄] …".
 * 글자 수는 바이트가 아니라 글자(코드 포인트)로 센다. 띄어쓰기와 문장 부호도 한 글자다.
 *
 * 이 파일은 자동 등록 대상이 아니고 게임에 실리지 않는다(시험만 import 한다). 그림 · 소리 쪽 이름은 env 로 받는다.
 */
import {
  Achievements,
  Affixes,
  Allies,
  Biomes,
  Bosses,
  Cards,
  Characters,
  Enemies,
  Events,
  Lores,
  MetaUpgrades,
  Mutators,
  Projectiles,
  Props,
  Sets,
  Skills,
  Stories,
  Weapons,
} from '@/sim/registry';
import { baseRunMods } from '@/sim/mods';
import { PERKS, RUN_FLAGS } from '@/sim/run';
import { BASE_STATS } from '@/sim/types';
import type {
  AchievementDef,
  AffixDef,
  AllyDef,
  BiomeDef,
  BossDef,
  CardDef,
  CharacterDef,
  Described,
  EnemyDef,
  EventDef,
  EventOutcome,
  LoreDef,
  LText,
  MetaUpgradeDef,
  MutatorDef,
  ProjectileDef,
  PropDef,
  RunMods,
  SetDef,
  SkillDef,
  StatMod,
  StoryDef,
  WeaponDef,
} from '@/sim/types';

// ── 규칙 ────────────────────────────────────────────────────────────────────

export const NAME = 10;
export const LINE = 34;
export const LORE_LINE = 40;
export const MIN_WINDUP = 0.35;
/** 우두머리의 무늬가 덮어야 하는 거리. 싸움터에서 서로 이보다 멀어질 일은 드물다 */
export const FAR = 1000;

/** 화면에 쓰지 않는 말. 앞쪽은 DESIGN.md 4장(광고 문구·번역투·영어 게임 용어), 뒤쪽은 3장 표의 "쓰지 않는 말" 가운데 다른 낱말에 섞여 들지 않는 것 */
export const BANNED: readonly string[] = [
  '버프',
  '디버프',
  '스택',
  '쿨타임',
  '쿨다운',
  'HP',
  '강력한',
  '압도적',
  '궁극',
  '전설의',
  '당신',
  '놀라운',
  '진정한',
  '경험하세요',
  '지금 바로',
  '스킬',
  '아이템',
  '시너지',
  '경험치',
  '엘리트',
  '뮤테이터',
  '스테이지',
  '크리티컬',
  '포션',
  '캐릭터',
  '레벨',
  '골드',
  '코인',
  '호스트',
  '클라이언트',
  '게임 오버',
];

const SUITS = ['fire', 'frost', 'shock', 'poison', 'shadow', 'moon', 'wind', 'luck'];
const RANKS = ['pi', 'tti', 'kkut', 'gwang'];
const ELEMENTS = ['phys', 'fire', 'frost', 'shock', 'poison', 'shadow', 'moon', 'wind'];
const TIERS = ['fodder', 'grunt', 'heavy', 'elite'];
const STATUSES = ['burn', 'poison', 'chill', 'freeze', 'shock', 'curse', 'stun', 'slow'];
const EMOJI = /\p{Extended_Pictographic}|️/u;
/** 인장 글자: 한글 한 음절 */
const HANGUL_SYLLABLE = /^[가-힣]$/u;

/**
 * 업적 · 도감이 조건으로 쓸 수 있는 카운터 (src/meta/types.ts 의 이름 규칙 + docs/plan/meta.md 4장의 새 카운터).
 * 이 밖에 콘텐츠가 ctx.count('…') 로 올리는 이름과 env.counters 로 더한 이름도 받는다.
 */
export const COUNTERS: readonly string[] = [
  'runs',
  'wins',
  'dawns',
  'kills',
  'usurps',
  'crowCuts',
  'playSeconds',
  'bossKills',
  'coins',
  'cards',
  'awakens',
  'revives',
  'eliteKills',
  'chests',
  'events',
  'daily',
  'quietCheotdak',
  'bossCrowCuts',
  'coopWins',
  'earned:feathers',
  'earned:eggs',
  'max:act',
  'max:depthWon',
  'max:endless',
  'max:level',
  'max:usurpChain',
  'max:cardsHeld',
  'max:noHitBoss',
  'max:account',
  'max:mastery',
  'max:upgrades',
  'max:seen',
  'max:roster',
  'max:setKinds',
  'max:awakensRun',
  'max:dailyStreak',
  'max:whimsWon',
];

/** 뒤에 id 가 붙는 카운터. 붙은 id 가 그 종류에 있어야 한다 */
const COUNTER_FAMILIES: ReadonlyArray<{ prefix: string; kinds: ReadonlyArray<keyof ContentSet> }> = [
  { prefix: 'kill:', kinds: ['enemies'] },
  { prefix: 'boss:', kinds: ['bosses'] },
  { prefix: 'char:', kinds: ['characters'] },
  { prefix: 'win:', kinds: ['characters'] },
  { prefix: 'set:', kinds: ['sets'] },
  { prefix: 'weapon:', kinds: ['weapons'] },
  { prefix: 'lore:', kinds: ['lores'] },
  { prefix: 'lostTo:', kinds: ['enemies', 'bosses'] },
  { prefix: 'max:mastery:', kinds: ['characters'] },
];

// ── 꾸러미와 환경 ────────────────────────────────────────────────────────────

/** 검사할 정의 묶음. 종류마다 배열 하나 */
export interface ContentSet {
  projectiles: readonly ProjectileDef[];
  weapons: readonly WeaponDef[];
  skills: readonly SkillDef[];
  cards: readonly CardDef[];
  sets: readonly SetDef[];
  allies: readonly AllyDef[];
  characters: readonly CharacterDef[];
  enemies: readonly EnemyDef[];
  affixes: readonly AffixDef[];
  bosses: readonly BossDef[];
  props: readonly PropDef[];
  biomes: readonly BiomeDef[];
  events: readonly EventDef[];
  stories: readonly StoryDef[];
  lores: readonly LoreDef[];
  mutators: readonly MutatorDef[];
  upgrades: readonly MetaUpgradeDef[];
  achievements: readonly AchievementDef[];
}

const KINDS: ReadonlyArray<keyof ContentSet> = [
  'projectiles',
  'weapons',
  'skills',
  'cards',
  'sets',
  'allies',
  'characters',
  'enemies',
  'affixes',
  'bosses',
  'props',
  'biomes',
  'events',
  'stories',
  'lores',
  'mutators',
  'upgrades',
  'achievements',
];

/** 문제를 모으는 절. rules.test.ts 는 절마다 시험 하나를 둔다 */
export const SECTIONS = ['탄', '연장', '재주', '패', '족보', '아군', '밤손님', '닭', '수식어', '우두머리', '소품', '경', '사건', '이야기', '굴', '도안', '소스'] as const;
export type Section = (typeof SECTIONS)[number];
export type GateReport = Record<Section, string[]>;

/** 리그 폴더 (src/render/rigs/<폴더>) */
export type RigFolder = 'creatures' | 'weapons' | 'props' | 'allies' | 'bosses';

/**
 * 콘텐츠 밖의 이름들. 콘텐츠는 그림 · 소리를 import 하지 않으므로 시험이 넘겨준다(tests/content/_gate.ts).
 * 빠진 칸의 검사는 건너뛴다(perks · flags 는 엔진의 목록이 기본값이다).
 */
export interface GateEnv {
  /** 그려 둔 도안 이름인가 (src/render/icons) */
  motif?: (name: string) => boolean;
  /** 등록된 소리 이름인가 (src/audio/sounds) */
  sound?: (name: string) => boolean;
  /** 등록된 연출 이름인가 (src/render/fx) */
  fx?: (kind: string) => boolean;
  /** 리그 폴더의 이름들. 빠진 폴더는 보지 않는다 */
  rigs?: Partial<Record<RigFolder, ReadonlySet<string>>>;
  /** 표제 글꼴(우두머리 인장)이 담은 글자인가 (public/fonts/manifest.json) */
  displayGlyph?: (ch: string) => boolean;
  /** 특전 이름 (기본: 엔진의 PERKS) */
  perks?: readonly string[];
  /** 규칙 깃발 이름 (기본: 엔진의 RUN_FLAGS) */
  flags?: readonly string[];
  /** COUNTERS 밖에 더 받을 카운터 이름 */
  counters?: readonly string[];
  /** 소스 글자 (파일 경로 → 내용). 함수 안의 글 · id · 소리 · 연출을 읽는다 */
  sources?: Readonly<Record<string, string>>;
  /** true 면 각성 열쇠 패 하나를 연장 여럿(재주 여럿)이 함께 써도 받는다. 패 하나로 두 연장을 보이는 안내서 예시만 쓴다 */
  sharedKeys?: boolean;
}

/** 지금 등록소에 든 것 전부 */
export function registeredContent(): ContentSet {
  return {
    projectiles: Projectiles.all(),
    weapons: Weapons.all(),
    skills: Skills.all(),
    cards: Cards.all(),
    sets: Sets.all(),
    allies: Allies.all(),
    characters: Characters.all(),
    enemies: Enemies.all(),
    affixes: Affixes.all(),
    bosses: Bosses.all(),
    props: Props.all(),
    biomes: Biomes.all(),
    events: Events.all(),
    stories: Stories.all(),
    lores: Lores.all(),
    mutators: Mutators.all(),
    upgrades: MetaUpgrades.all(),
    achievements: Achievements.all(),
  };
}

/** 문제 전부를 한 줄씩 */
export function allProblems(report: GateReport): string[] {
  return SECTIONS.flatMap((s) => report[s]);
}

// ── 가리킬 수 있는 것 ──────────────────────────────────────────────────────

interface Ref {
  kind: string;
  has(id: string): boolean;
}

class Known {
  private readonly maps = new Map<keyof ContentSet, Map<string, { id: string }>>();

  constructor(sets: ReadonlyArray<Partial<ContentSet>>) {
    for (const k of KINDS) {
      const m = new Map<string, { id: string }>();
      for (const s of sets) for (const d of (s[k] ?? []) as ReadonlyArray<{ id: string }>) m.set(d.id, d);
      this.maps.set(k, m);
    }
  }

  ref(k: keyof ContentSet, kind: string): Ref {
    const m = this.maps.get(k)!;
    return { kind, has: (id) => m.has(id) };
  }

  find<K extends keyof ContentSet>(k: K, id: string): ContentSet[K][number] | undefined {
    return this.maps.get(k)!.get(id) as ContentSet[K][number] | undefined;
  }

  count(k: keyof ContentSet): number {
    return this.maps.get(k)!.size;
  }

  all<K extends keyof ContentSet>(k: K): Array<ContentSet[K][number]> {
    return [...this.maps.get(k)!.values()] as Array<ContentSet[K][number]>;
  }
}

// ── 도구 ────────────────────────────────────────────────────────────────────

const len = (s: string): number => [...s].length;

class Report {
  readonly problems: string[] = [];
  constructor(private readonly kind: string) {}

  add(id: string, what: string): void {
    this.problems.push(`[${this.kind} ${id}] ${what}`);
  }

  /** 글 한 줄: 있어야 하고, 비어 있지 않고, max 자를 넘지 않는다 */
  text(id: string, field: string, t: LText | undefined, max: number, required = true): void {
    if (t === undefined || t === null) {
      if (required) this.add(id, `${field} 가 없다`);
      return;
    }
    if (typeof t.ko !== 'string' || t.ko.trim() === '') {
      this.add(id, `${field}.ko 가 비어 있다`);
      return;
    }
    if (t.ko !== t.ko.trim()) this.add(id, `${field} 앞뒤에 빈칸이 있다: "${t.ko}"`);
    if (/[\n\r\t]/.test(t.ko)) this.add(id, `${field} 안에 줄바꿈 · 탭이 있다. 한 줄씩 따로 적는다: ${JSON.stringify(t.ko)}`);
    const n = len(t.ko);
    if (n > max) this.add(id, `${field} 가 ${n}자다 (최대 ${max}자): "${t.ko}"`);
  }

  /** 글 여러 줄: 줄 수와 줄마다의 길이 */
  lines(id: string, field: string, list: LText[] | undefined, maxLines: number, max: number, required = false): void {
    if (list === undefined) {
      if (required) this.add(id, `${field} 가 없다`);
      return;
    }
    if (!Array.isArray(list)) {
      this.add(id, `${field} 는 배열이어야 한다`);
      return;
    }
    if (required && list.length === 0) this.add(id, `${field} 가 비어 있다`);
    if (list.length > maxLines) this.add(id, `${field} 가 ${list.length}줄이다 (최대 ${maxLines}줄)`);
    list.forEach((t, i) => this.text(id, `${field}[${i}]`, t, max));
  }

  described(id: string, d: Described, prefix = ''): void {
    this.text(id, `${prefix}name`, d.name, NAME);
    this.text(id, `${prefix}desc`, d.desc, LINE);
    this.lines(id, `${prefix}detail`, d.detail, 3, LINE);
  }

  ref(id: string, field: string, reg: Ref, target: string | undefined): void {
    if (target === undefined) return;
    if (!reg.has(target)) this.add(id, `${field} 가 가리키는 ${reg.kind} "${target}" 이(가) 없다`);
  }

  mods(id: string, field: string, mods: readonly StatMod[] | undefined): void {
    if (mods === undefined) return;
    if (!Array.isArray(mods)) {
      this.add(id, `${field} 는 StatMod 배열이어야 한다`);
      return;
    }
    mods.forEach((m, i) => {
      if (!(m.stat in BASE_STATS)) this.add(id, `${field}[${i}].stat "${String(m.stat)}" 은(는) 없는 스탯이다`);
      if (m.add === undefined && m.pct === undefined && m.mult === undefined) this.add(id, `${field}[${i}] 에 add·pct·mult 가 하나도 없다`);
      for (const k of ['add', 'pct', 'mult'] as const) {
        const v = m[k];
        if (v !== undefined && !Number.isFinite(v)) this.add(id, `${field}[${i}].${k} 가 숫자가 아니다`);
      }
    });
  }

  num(id: string, field: string, v: unknown, min: number, exclusive = false): void {
    if (typeof v !== 'number' || !Number.isFinite(v)) {
      this.add(id, `${field} 가 숫자가 아니다: ${String(v)}`);
      return;
    }
    if (exclusive ? v <= min : v < min) this.add(id, `${field} = ${v} (${min} ${exclusive ? '보다 커야' : '이상이어야'} 한다)`);
  }

  /** 리그 이름이 그 폴더에 있는가 (env 에 그 폴더가 없으면 보지 않는다) */
  rig(id: string, field: string, env: GateEnv, folder: RigFolder, name: string | undefined, required: boolean): void {
    if (name === undefined || name === '') {
      if (required) this.add(id, `${field} 가 없다`);
      return;
    }
    const have = env.rigs?.[folder];
    if (have !== undefined && !have.has(name)) this.add(id, `${field} "${name}" 은(는) src/render/rigs/${folder}/ 에 없는 그림이다`);
  }

  /**
   * 정의 안의 모든 글(LText 꼴의 객체)을 찾아 쓰지 않는 말·이모지·멋부린 문장 부호를 본다.
   * 함수 안에 적힌 글(대사 등)은 소스 검사가 따로 본다.
   */
  vocabulary(id: string, def: unknown): void {
    let bangs = 0;
    const seen = new Set<unknown>();
    const walk = (v: unknown, path: string): void => {
      if (v === null || typeof v !== 'object' || seen.has(v)) return;
      seen.add(v);
      if (Array.isArray(v)) {
        v.forEach((x, i) => walk(x, `${path}[${i}]`));
        return;
      }
      const o = v as Record<string, unknown>;
      if (typeof o.ko === 'string') {
        for (const p of textProblems(o.ko)) this.add(id, `${path}: ${p}`);
        if (typeof o.en === 'string' && EMOJI.test(o.en)) this.add(id, `${path}.en 에 이모지가 있다: "${o.en}"`);
        bangs += (o.ko.match(/!/g) ?? []).length;
        return;
      }
      for (const k of Object.keys(o)) walk(o[k], path === '' ? k : `${path}.${k}`);
    };
    walk(def, '');
    if (bangs > 1) this.add(id, `느낌표가 ${bangs}개다 (꼭 필요한 대사에 한 번만)`);
  }
}

/** 화면 글 한 줄의 문제 (쓰지 않는 말 · 이모지 · 줄표 · 말줄임표) */
export function textProblems(ko: string): string[] {
  const out: string[] = [];
  for (const w of BANNED) if (ko.includes(w)) out.push(`쓰지 않는 말 "${w}": "${ko}"`);
  if (EMOJI.test(ko)) out.push(`이모지가 있다: "${ko}"`);
  if (ko.includes('—')) out.push(`줄표(—)로 끊어 쳤다: "${ko}"`);
  if (ko.includes('…') || ko.includes('...')) out.push(`말줄임표가 있다: "${ko}"`);
  return out;
}

function awaken(r: Report, id: string, known: Known, a: { requires: string; name: LText; desc: LText } | undefined): void {
  if (a === undefined) return;
  r.ref(id, 'awaken.requires', known.ref('cards', 'card'), a.requires);
  const card = known.find('cards', a.requires);
  if (card?.special === true) r.add(id, `awaken.requires "${a.requires}" 은(는) 고르기에 나오지 않는 패(special)라 열쇠가 될 수 없다`);
  r.text(id, 'awaken.name', a.name, NAME);
  r.text(id, 'awaken.desc', a.desc, LINE);
}

/** 각성 열쇠 패 하나는 연장 하나 · 재주 하나까지만 연다(cards.md §16). 검사하는 묶음 안에서 겹친 것을 찾는다 */
function oneKey(r: Report, defs: ReadonlyArray<{ id: string; awaken?: { requires: string } }>, what: string): void {
  const by = new Map<string, string[]>();
  for (const d of defs) {
    if (d.awaken === undefined) continue;
    const ids = by.get(d.awaken.requires) ?? [];
    ids.push(d.id);
    by.set(d.awaken.requires, ids);
  }
  for (const [key, ids] of by) {
    if (ids.length < 2) continue;
    for (const id of ids) r.add(id, `각성 열쇠 "${key}" 를 ${what} ${ids.join(' · ')} 가 함께 쓴다. 패 하나는 ${what} 하나의 열쇠만 된다 (cards.md §16)`);
  }
}

function levels(r: Report, id: string, list: Array<{ desc: LText }> | undefined): void {
  if (!Array.isArray(list) || list.length !== 4) {
    r.add(id, `levels 는 2~5단계의 설명 4줄이어야 한다 (지금 ${Array.isArray(list) ? list.length : 0}줄)`);
    return;
  }
  list.forEach((l, i) => r.text(id, `levels[${i}].desc (${i + 2}단계)`, l.desc, LINE));
}

function unlock(r: Report, id: string, known: Known, u: string | undefined): void {
  // 업적이 하나라도 등록된 뒤부터는 해금 조건이 실제 업적을 가리켜야 한다
  if (u !== undefined && known.count('achievements') > 0) r.ref(id, 'unlock', known.ref('achievements', 'achievement'), u);
}

function statuses(r: Report, id: string, field: string, list: Array<{ id: string; power: number; duration: number; chance?: number }> | undefined): void {
  if (list === undefined) return;
  list.forEach((s, i) => {
    if (!STATUSES.includes(s.id)) r.add(id, `${field}[${i}].id "${s.id}" 은(는) 없는 상태이상이다`);
    r.num(id, `${field}[${i}].duration`, s.duration, 0, true);
    if (s.chance !== undefined && (s.chance <= 0 || s.chance > 1)) r.add(id, `${field}[${i}].chance = ${s.chance} (0 초과 1 이하)`);
  });
}

/** 카운터 이름이 알려진 것인가. 문제가 있으면 그 말을, 없으면 null */
function counterProblem(name: string, known: Known, extra: ReadonlySet<string>): string | null {
  if (COUNTERS.includes(name) || extra.has(name)) return null;
  for (const f of COUNTER_FAMILIES) {
    if (!name.startsWith(f.prefix)) continue;
    const rest = name.slice(f.prefix.length);
    if (rest === '') return `카운터 "${name}" 에 id 가 없다`;
    if (f.kinds.some((k) => known.find(k, rest) !== undefined)) return null;
    return `카운터 "${name}" 의 "${rest}" 이(가) 없다 (${f.prefix} 뒤에는 ${f.kinds.join(' · ')} 의 id)`;
  }
  return `카운터 "${name}" 은(는) 아무도 올리지 않는다 (src/meta/types.ts 의 이름 · docs/plan/meta.md 4장 · 콘텐츠의 ctx.count 이름)`;
}

/** 특전 이름: PERKS 의 이름 하나, 뒤에 ':<양의 정수>' 가 붙어도 된다 */
function perkProblem(perk: string, perks: readonly string[]): string | null {
  const names = perks.map((p) => p.replace(/:n$/, ''));
  const m = /^([A-Za-z][A-Za-z0-9]*)(?::(\d+))?$/.exec(perk);
  if (m === null) return `perk "${perk}" 은(는) "이름" 이나 "이름:단계" 꼴이어야 한다 (단계는 엔진이 붙인다. 보통은 이름만 적는다)`;
  if (m[2] !== undefined && !(Number(m[2]) > 0)) return `perk "${perk}" 의 단계는 1 이상이어야 한다`;
  if (!names.includes(m[1]!)) return `perk "${m[1]}" 은(는) 엔진이 모르는 특전이다 (${names.join(' · ')})`;
  return null;
}

/** 변덕이 쓰는 깃발 이름: apply 를 실제로 돌려 본 것 + apply 소스에 적힌 것 */
function mutatorFlags(d: MutatorDef): { names: Set<string>; threw: string | null } {
  const names = new Set<string>();
  const src = typeof d.apply === 'function' ? d.apply.toString() : '';
  for (const m of src.matchAll(/\bflags\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*(['"`])([^'"`]+)\2\s*\])/g)) names.add(m[1] ?? m[3]!);
  const base = baseRunMods();
  const flags = new Proxy(base.flags, {
    set(t, k, v): boolean {
      if (typeof k === 'string') names.add(k);
      t[k as string] = v as boolean;
      return true;
    },
    get(t, k): unknown {
      if (typeof k === 'string' && !(k in Object.prototype)) names.add(k);
      return t[k as string];
    },
  });
  const mods: RunMods = { ...base, flags };
  let threw: string | null = null;
  try {
    d.apply(mods);
  } catch (err) {
    threw = err instanceof Error ? err.message : String(err);
  }
  // mods.flags 를 통째로 바꿔 끼웠으면 프록시를 거치지 않는다: 남은 깃발 이름을 다 본다
  for (const name of Object.keys(mods.flags ?? {})) names.add(name);
  return { names, threw };
}

// ── 검사 ────────────────────────────────────────────────────────────────────

/**
 * check 의 정의들을 검사한다.
 * 가리키는 id 는 known 안에서 찾는다. known 을 주지 않으면 지금 등록소에 든 것과 check 를 합친 것이다.
 */
export function checkContent(check: Partial<ContentSet>, env: GateEnv = {}, known?: Partial<ContentSet>): GateReport {
  const k = new Known(known === undefined ? [registeredContent(), check] : [known, check]);
  const list = <K extends keyof ContentSet>(key: K): ContentSet[K] => (check[key] ?? []) as ContentSet[K];
  const out = {} as GateReport;
  for (const s of SECTIONS) out[s] = [];

  // 콘텐츠가 ctx.count 로 올리는 카운터
  const raised = new Set(env.counters ?? []);
  for (const src of Object.values(env.sources ?? {})) for (const m of src.matchAll(/\.count\(\s*(['"])([^'"\n]+)\1/g)) raised.add(m[2]!);

  // 탄
  {
    const r = new Report('탄');
    for (const d of list('projectiles')) {
      r.num(d.id, 'radius', d.radius, 0, true);
      if (d.look === undefined || typeof d.look.shape !== 'string') r.add(d.id, 'look.shape 가 없다');
      const m = d.motion;
      if (m !== undefined) {
        if (m.kind === 'lob') r.num(d.id, 'motion.airtime', m.airtime, 0, true);
        if (m.kind === 'orbit') r.num(d.id, 'motion.radius', m.radius, 0, true);
        if (m.kind === 'boomerang') r.num(d.id, 'motion.out', m.out, 0, true);
        if (m.kind === 'sine') r.num(d.id, 'motion.freq', m.freq, 0, true);
        if (m.kind === 'hang') r.num(d.id, 'motion.hold', m.hold, 0, true);
        if (m.kind === 'homing') r.num(d.id, 'motion.turn', m.turn, 0, true);
        if (m.kind === 'drag') r.num(d.id, 'motion.drag', m.drag, 0);
      }
      // 0 이면 틱마다 맞힌다. 적은 사람의 뜻이 아닐 것이다
      if (d.rehit !== undefined) r.num(d.id, 'rehit', d.rehit, 0.05);
      r.vocabulary(d.id, d);
    }
    out['탄'] = r.problems;
  }

  // 연장
  {
    const r = new Report('연장');
    for (const d of list('weapons')) {
      r.described(d.id, d);
      levels(r, d.id, d.levels);
      awaken(r, d.id, k, d.awaken);
      unlock(r, d.id, k, d.unlock);
      r.num(d.id, 'rate', d.rate, 0, true);
      if (d.rateAt !== undefined) {
        for (let lv = 1; lv <= 5; lv++) {
          r.num(d.id, `rateAt(${lv}, false)`, d.rateAt(lv, false), 0, true);
          r.num(d.id, `rateAt(${lv}, true)`, d.rateAt(lv, true), 0, true);
        }
        // rate 는 고르기 화면의 기준값이다: 1단계의 실제 값과 같아야 한다
        if (d.rateAt(1, false) !== d.rate) r.add(d.id, `rateAt(1, false) = ${d.rateAt(1, false)} 인데 rate = ${d.rate} 다 (같아야 한다)`);
      }
      if (!ELEMENTS.includes(d.element)) r.add(d.id, `element "${d.element}" 은(는) 없는 기운이다`);
      if (d.mode === 'charge') r.num(d.id, 'chargeTime (mode 가 charge 면 있어야 한다)', d.chargeTime, 0, true);
      if (d.chargeTimeAt !== undefined) {
        for (let lv = 1; lv <= 5; lv++) {
          r.num(d.id, `chargeTimeAt(${lv}, false)`, d.chargeTimeAt(lv, false), 0, true);
          r.num(d.id, `chargeTimeAt(${lv}, true)`, d.chargeTimeAt(lv, true), 0, true);
        }
        // chargeTime 은 고르기 화면의 기준값이다: 1단계의 실제 값과 같아야 한다
        if (d.chargeTimeAt(1, false) !== d.chargeTime) r.add(d.id, `chargeTimeAt(1, false) = ${d.chargeTimeAt(1, false)} 인데 chargeTime = ${d.chargeTime} 다 (같아야 한다)`);
      }
      if (typeof d.fire !== 'function') r.add(d.id, 'fire 가 없다');
      if (!d.icon || typeof d.icon.motif !== 'string' || d.icon.motif === '') r.add(d.id, 'icon.motif 가 없다');
      r.rig(d.id, 'held', env, 'weapons', d.held, true);
      // 발사음: 적지 않으면 id 이름의 소리, 그것도 없으면 기본 소리. 적었다면 있는 소리여야 한다
      if (d.sound !== undefined && env.sound !== undefined && !env.sound(d.sound)) r.add(d.id, `sound "${d.sound}" 은(는) 없는 소리다 (src/audio/sounds 의 이름)`);
      r.vocabulary(d.id, d);
    }
    if (env.sharedKeys !== true) oneKey(r, list('weapons'), '연장');
    out['연장'] = r.problems;
  }

  // 재주
  {
    const r = new Report('재주');
    for (const d of list('skills')) {
      r.described(d.id, d);
      levels(r, d.id, d.levels);
      awaken(r, d.id, k, d.awaken);
      unlock(r, d.id, k, d.unlock);
      r.num(d.id, 'cooldown', d.cooldown, 0);
      if (!ELEMENTS.includes(d.element)) r.add(d.id, `element "${d.element}" 은(는) 없는 기운이다`);
      if (d.suit !== undefined && !SUITS.includes(d.suit)) r.add(d.id, `suit "${d.suit}" 은(는) 없는 기운이다`);
      if (d.cooldown > 0 && typeof d.cast !== 'function') r.add(d.id, 'cooldown 이 0 보다 큰데 cast 가 없다');
      if (d.cooldown === 0 && typeof d.update !== 'function') r.add(d.id, 'cooldown 이 0 인데(늘 켜진 재주) update 가 없다');
      if (!d.icon || typeof d.icon.motif !== 'string' || d.icon.motif === '') r.add(d.id, 'icon.motif 가 없다');
      r.vocabulary(d.id, d);
    }
    if (env.sharedKeys !== true) oneKey(r, list('skills'), '재주');
    out['재주'] = r.problems;
  }

  // 패
  {
    const r = new Report('패');
    for (const d of list('cards')) {
      r.described(d.id, d);
      unlock(r, d.id, k, d.unlock);
      if (!SUITS.includes(d.suit)) r.add(d.id, `suit "${d.suit}" 은(는) 없는 기운이다 (${SUITS.join(' · ')})`);
      if (!RANKS.includes(d.rank)) r.add(d.id, `rank "${d.rank}" 은(는) 없는 급이다 (${RANKS.join(' · ')})`);
      if (d.maxStacks !== undefined && (!Number.isInteger(d.maxStacks) || d.maxStacks < 1)) r.add(d.id, `maxStacks = ${d.maxStacks} (1 이상의 정수)`);
      if (!d.icon || typeof d.icon.motif !== 'string' || d.icon.motif === '') r.add(d.id, 'icon.motif 가 없다');
      if (d.mods === undefined && d.hooks === undefined) r.add(d.id, 'mods 도 hooks 도 없다. 아무 일도 하지 않는 패다');
      if (d.mods !== undefined) {
        const max = d.maxStacks ?? { pi: 5, tti: 3, kkut: 2, gwang: 1 }[d.rank] ?? 1;
        for (let n = 1; n <= max; n++) r.mods(d.id, `mods(${n})`, d.mods(n));
      }
      r.vocabulary(d.id, d);
    }
    out['패'] = r.problems;
  }

  // 족보
  {
    const r = new Report('족보');
    const cards = k.ref('cards', 'card');
    for (const d of list('sets')) {
      r.described(d.id, d);
      if ('cards' in d.need) {
        if (d.need.cards.length < 2) r.add(d.id, 'need.cards 는 패 두 장 이상이어야 한다');
        d.need.cards.forEach((c, i) => r.ref(d.id, `need.cards[${i}]`, cards, c));
      } else {
        if (!SUITS.includes(d.need.suit)) r.add(d.id, `need.suit "${d.need.suit}" 은(는) 없는 기운이다`);
        if (!Number.isInteger(d.need.count) || d.need.count < 2) r.add(d.id, `need.count = ${d.need.count} (2 이상의 정수)`);
      }
      if (d.mods === undefined && d.hooks === undefined) r.add(d.id, 'mods 도 hooks 도 없다');
      r.mods(d.id, 'mods', d.mods);
      r.vocabulary(d.id, d);
    }
    out['족보'] = r.problems;
  }

  // 아군
  {
    const r = new Report('아군');
    for (const d of list('allies')) {
      r.text(d.id, 'name', d.name, NAME);
      r.num(d.id, 'radius', d.radius, 0, true);
      r.num(d.id, 'life', d.life, 0, true);
      if (d.tauntRange !== undefined) r.num(d.id, 'tauntRange', d.tauntRange, 0, true);
      if ((d.tauntRange !== undefined || d.tauntFilter !== undefined) && d.taunt !== true) r.add(d.id, 'tauntRange·tauntFilter 는 taunt 가 true 일 때만 뜻이 있다');
      if (typeof d.brain !== 'function') r.add(d.id, 'brain 이 없다');
      r.rig(d.id, 'rig', env, 'allies', d.rig, true);
      r.vocabulary(d.id, d);
    }
    out['아군'] = r.problems;
  }

  // 밤손님
  {
    const r = new Report('밤손님');
    for (const d of list('characters')) {
      r.text(d.id, 'name', d.name, NAME);
      r.text(d.id, 'epithet', d.epithet, 14);
      const titles = (d as { titles?: LText[] }).titles;
      if (titles !== undefined) {
        if (!Array.isArray(titles) || titles.length !== 3) r.add(d.id, 'titles 는 숙련 12 · 15 · 20 의 칭호 3줄이어야 한다');
        else titles.forEach((t, i) => r.text(d.id, `titles[${i}]`, t, 14));
      }
      r.lines(d.id, 'blurb', d.blurb, 2, LINE, true);
      r.ref(d.id, 'weapon', k.ref('weapons', 'weapon'), d.weapon);
      d.altWeapons?.forEach((w, i) => r.ref(d.id, `altWeapons[${i}]`, k.ref('weapons', 'weapon'), w));
      r.ref(d.id, 'startSkill', k.ref('skills', 'skill'), d.startSkill);
      d.startCards?.forEach((c, i) => r.ref(d.id, `startCards[${i}]`, k.ref('cards', 'card'), c));
      unlock(r, d.id, k, d.unlock);
      if (d.base) for (const key of Object.keys(d.base)) if (!(key in BASE_STATS)) r.add(d.id, `base.${key} 은(는) 없는 스탯이다`);
      r.described(d.id, d.passive, 'passive.');
      r.mods(d.id, 'passive.mods', d.passive.mods);
      r.described(d.id, d.active, 'active.');
      r.num(d.id, 'active.cooldown', d.active.cooldown, 0, true);
      if (typeof d.active.cast !== 'function') r.add(d.id, 'active.cast 가 없다');
      r.num(d.id, 'dash.dist', d.dash.dist, 0, true);
      r.num(d.id, 'dash.time', d.dash.time, 0, true);
      r.num(d.id, 'dash.iframes', d.dash.iframes, 0);
      r.num(d.id, 'dash.cooldown', d.dash.cooldown, 0, true);
      r.num(d.id, 'dash.charges', d.dash.charges, 1);
      r.rig(d.id, 'rig', env, 'creatures', d.rig, true);
      r.vocabulary(d.id, d);
    }
    out['밤손님'] = r.problems;
  }

  // 닭
  {
    const r = new Report('닭');
    const projs = k.ref('projectiles', 'projectile');
    const enemies = k.ref('enemies', 'enemy');
    for (const d of list('enemies')) {
      r.text(d.id, 'name', d.name, NAME);
      r.text(d.id, 'blurb', d.blurb, LINE);
      r.lines(d.id, 'lore', d.lore, 3, LORE_LINE);
      if (!TIERS.includes(d.tier)) r.add(d.id, `tier "${d.tier}" 은(는) 없다 (${TIERS.join(' · ')})`);
      r.num(d.id, 'hp', d.hp, 0, true);
      r.num(d.id, 'speed', d.speed, 0);
      r.num(d.id, 'radius', d.radius, 0, true);
      r.num(d.id, 'touch', d.touch, 0);
      r.num(d.id, 'xp', d.xp, 0);
      // 넉백과 당김을 무게로 나눈다: 0 이면 닭이 싸움터 밖 어딘가(NaN)로 사라진다
      if (d.mass !== undefined) r.num(d.id, 'mass', d.mass, 0, true);
      const mv = d.move;
      if (mv === undefined) r.add(d.id, 'move 가 없다');
      else if (mv.kind === 'keepRange') {
        r.num(d.id, 'move.min', mv.min, 0);
        if (!(mv.min <= mv.max)) r.add(d.id, `move 의 min(${mv.min}) 이 max(${mv.max}) 보다 크다`);
      } else if (mv.kind === 'orbit') r.num(d.id, 'move.radius', mv.radius, 0, true);
      else if (mv.kind === 'hop') {
        r.num(d.id, 'move.interval', mv.interval, 0, true);
        r.num(d.id, 'move.dist', mv.dist, 0, true);
      } else if (mv.kind === 'zigzag') r.num(d.id, 'move.period', mv.period, 0, true);
      else if (mv.kind === 'ambush') r.num(d.id, 'move.wake', mv.wake, 0, true);
      if (!d.look || !(d.look.size > 0)) r.add(d.id, 'look.size 가 없다');
      d.immune?.forEach((s) => {
        if (!STATUSES.includes(s)) r.add(d.id, `immune 의 "${s}" 은(는) 없는 상태이상이다`);
      });
      if (d.resist) for (const key of Object.keys(d.resist)) if (!ELEMENTS.includes(key)) r.add(d.id, `resist.${key} 은(는) 없는 기운이다`);
      (d.attacks ?? []).forEach((a, i) => {
        const at = `attacks[${i}](${a.kind})`;
        // 닭의 공격에는 반드시 전조가 있다
        if (!(a.windup >= MIN_WINDUP)) r.add(d.id, `${at}.windup = ${a.windup}. 전조는 ${MIN_WINDUP}초 이상이어야 한다`);
        r.num(d.id, `${at}.cooldown`, a.cooldown, 0, true);
        if (a.range && !(a.range[0] <= a.range[1])) r.add(d.id, `${at}.range 는 [최소, 최대] 순이어야 한다`);
        switch (a.kind) {
          case 'shoot':
            r.ref(d.id, `${at}.pattern.proj`, projs, a.pattern.proj);
            r.num(d.id, `${at}.pattern.count`, a.pattern.count, 1);
            r.num(d.id, `${at}.pattern.speed`, a.pattern.speed, 0);
            statuses(r, d.id, `${at}.pattern.status`, a.pattern.status);
            break;
          case 'summon':
            r.ref(d.id, `${at}.enemy`, enemies, a.enemy);
            r.num(d.id, `${at}.count`, a.count, 1);
            // 끝없이 불어나면 섬멸이 끝나지 않는다
            if (a.max !== undefined) r.num(d.id, `${at}.max`, a.max, 1);
            break;
          case 'lay':
            r.ref(d.id, `${at}.enemy`, enemies, a.enemy);
            r.num(d.id, `${at}.hatch`, a.hatch, 0);
            if (a.max !== undefined) r.num(d.id, `${at}.max`, a.max, 1);
            break;
          case 'charge':
            r.num(d.id, `${at}.speed`, a.speed, 0, true);
            r.num(d.id, `${at}.dist`, a.dist, 0, true);
            r.num(d.id, `${at}.damage`, a.damage, 0);
            break;
          case 'leap':
            r.num(d.id, `${at}.airtime`, a.airtime, 0, true);
            r.num(d.id, `${at}.radius`, a.radius, 0, true);
            r.num(d.id, `${at}.damage`, a.damage, 0);
            break;
          case 'burst':
            r.num(d.id, `${at}.fuse`, a.fuse, 0);
            r.num(d.id, `${at}.radius`, a.radius, 0, true);
            r.num(d.id, `${at}.damage`, a.damage, 0);
            statuses(r, d.id, `${at}.status`, a.status);
            break;
          case 'slam':
            r.num(d.id, `${at}.radius`, a.radius, 0, true);
            r.num(d.id, `${at}.damage`, a.damage, 0);
            statuses(r, d.id, `${at}.status`, a.status);
            break;
          case 'crow':
            r.num(d.id, `${at}.charge`, a.charge, 0, true);
            r.num(d.id, `${at}.radius`, a.radius, 0, true);
            r.num(d.id, `${at}.damage`, a.damage, 0);
            if (a.buff !== undefined) r.num(d.id, `${at}.buff`, a.buff, 0);
            break;
          case 'zone':
            statuses(r, d.id, `${at}.zone.status`, a.zone.status);
            break;
          case 'script':
            if (typeof a.run !== 'function') r.add(d.id, `${at}.run 이 없다`);
            break;
        }
      });
      r.vocabulary(d.id, d);
    }
    out['닭'] = r.problems;
  }

  // 수식어
  {
    const r = new Report('수식어');
    for (const d of list('affixes')) {
      r.text(d.id, 'name', d.name, 5);
      r.text(d.id, 'desc', d.desc, LINE);
      for (const key of ['hpMul', 'speedMul', 'damageMul', 'scaleMul'] as const) if (d[key] !== undefined) r.num(d.id, key, d[key], 0, true);
      r.vocabulary(d.id, d);
    }
    out['수식어'] = r.problems;
  }

  // 우두머리
  {
    const r = new Report('우두머리');
    for (const d of list('bosses')) {
      r.text(d.id, 'name', d.name, NAME);
      r.text(d.id, 'title', d.title, 16);
      r.lines(d.id, 'intro', d.intro, 2, 24, true);
      r.text(d.id, 'outro', d.outro, LINE, false);
      r.text(d.id, 'blurb', d.blurb, LINE);
      r.lines(d.id, 'lore', d.lore, 3, LORE_LINE);
      unlock(r, d.id, k, d.unlock);
      r.num(d.id, 'hp', d.hp, 0, true);
      r.num(d.id, 'speed', d.speed, 0);
      r.num(d.id, 'radius', d.radius, 0, true);
      r.num(d.id, 'touch', d.touch, 0);
      if (![0, 1, 2, 3, 4, 5].includes(d.act)) r.add(d.id, `act = ${d.act} (0~5)`);
      const seal = d.bar?.seal ?? '';
      if (!d.bar || len(seal) !== 1) r.add(d.id, `bar.seal 은 한 글자여야 한다: "${seal}"`);
      else if (!HANGUL_SYLLABLE.test(seal)) r.add(d.id, `bar.seal "${seal}" 은(는) 한글 한 음절(가~힣)이어야 한다 (한자는 글꼴에 없다)`);
      else if (env.displayGlyph !== undefined && !env.displayGlyph(seal)) r.add(d.id, `bar.seal "${seal}" 이(가) 표제 글꼴에 없다 (npm run fonts 를 다시 돌린다)`);
      r.rig(d.id, 'overlay', env, 'bosses', d.overlay, false);
      if (d.resist) for (const key of Object.keys(d.resist)) if (!ELEMENTS.includes(key)) r.add(d.id, `resist.${key} 은(는) 없는 기운이다`);
      const ph = d.phases;
      if (!Array.isArray(ph) || ph.length === 0) {
        r.add(d.id, 'phases 가 비어 있다');
      } else {
        for (let i = 0; i < ph.length; i++) {
          const p = ph[i]!;
          const at = `phases[${i}]`;
          if (i > 0 && !(p.until < ph[i - 1]!.until)) r.add(d.id, `${at}.until = ${p.until}. 앞 단계(${ph[i - 1]!.until})보다 작아야 한다`);
          if (!(p.until >= 0 && p.until < 1)) r.add(d.id, `${at}.until = ${p.until} (0 이상 1 미만)`);
          if (!Array.isArray(p.patterns) || p.patterns.length === 0) r.add(d.id, `${at}.patterns 가 비어 있다`);
          else {
            const ids = new Set<string>();
            for (const pt of p.patterns) {
              if (ids.has(pt.id)) r.add(d.id, `${at} 에 무늬 id "${pt.id}" 가 겹친다`);
              ids.add(pt.id);
              if (typeof pt.run !== 'function') r.add(d.id, `${at} 의 무늬 "${pt.id}" 에 run 이 없다`);
              if (pt.weight !== undefined) r.num(d.id, `${at} 의 무늬 "${pt.id}" 의 weight`, pt.weight, 0, true);
              if (pt.cooldown !== undefined) r.num(d.id, `${at} 의 무늬 "${pt.id}" 의 cooldown`, pt.cooldown, 0);
              if (pt.range !== undefined && !(Array.isArray(pt.range) && pt.range.length === 2 && pt.range[0] >= 0 && pt.range[0] < pt.range[1])) {
                r.add(d.id, `${at} 의 무늬 "${pt.id}" 의 range 는 [가까이, 멀리] 여야 한다 (지금 ${JSON.stringify(pt.range)})`);
              }
            }
          }
          if (Array.isArray(p.patterns) && p.patterns.length > 0) {
            // 어느 거리에 서 있어도 쓸 무늬가 하나는 있어야 한다. 빈 거리가 있으면 거기 선 밤손님을 보고만 있는다
            const spans = p.patterns.map((pt) => pt.range ?? [0, Infinity]).sort((a, b) => a[0] - b[0]);
            let reach = 0;
            for (const [lo, hi] of spans) {
              if (!(lo <= reach)) break;
              if (hi > reach) reach = hi;
            }
            if (reach < FAR) r.add(d.id, `${at}: 거리 ${reach} 부터 쓸 무늬가 없다 (range 없는 무늬를 하나 두거나 ${FAR} 까지 덮는다)`);
          }
          if (!Array.isArray(p.rest) || !(p.rest[0] >= 0) || !(p.rest[0] <= p.rest[1])) r.add(d.id, `${at}.rest 는 [최소, 최대] 초여야 한다`);
        }
        if (ph[ph.length - 1]!.until !== 0) r.add(d.id, `마지막 단계의 until 은 0 이어야 한다 (지금 ${ph[ph.length - 1]!.until})`);
      }
      r.vocabulary(d.id, d);
    }
    out['우두머리'] = r.problems;
  }

  // 소품
  {
    const r = new Report('소품');
    for (const d of list('props')) {
      r.text(d.id, 'name', d.name, NAME);
      if (d.r === undefined && d.rect === undefined) r.add(d.id, 'r 도 rect 도 없다');
      if (d.r !== undefined) r.num(d.id, 'r', d.r, 0, true);
      if (d.rect !== undefined) {
        r.num(d.id, 'rect.w', d.rect.w, 0, true);
        r.num(d.id, 'rect.h', d.rect.h, 0, true);
      }
      if (d.hp !== undefined) r.num(d.id, 'hp', d.hp, 0, true);
      d.drop?.forEach((x, i) => {
        if (!(x.chance > 0 && x.chance <= 1)) r.add(d.id, `drop[${i}].chance = ${x.chance} (0 초과 1 이하)`);
      });
      if (d.burst !== undefined) {
        if (d.hp === undefined) r.add(d.id, 'burst 는 부서지는 소품(hp)에만 뜻이 있다');
        r.num(d.id, 'burst.radius', d.burst.radius, 0, true);
        r.num(d.id, 'burst.enemyDamage', d.burst.enemyDamage, 0);
        r.num(d.id, 'burst.playerDamage', d.burst.playerDamage, 0);
        statuses(r, d.id, 'burst.status', d.burst.status);
      }
      if (d.onBreak !== undefined && d.hp === undefined) r.add(d.id, 'onBreak 는 부서지는 소품(hp)에만 불린다');
      r.rig(d.id, 'rig', env, 'props', d.rig, true);
      r.vocabulary(d.id, d);
    }
    out['소품'] = r.problems;
  }

  // 경
  {
    const r = new Report('경');
    for (const d of list('biomes')) {
      r.text(d.id, 'name', d.name, NAME);
      r.text(d.id, 'place', d.place, 16);
      if (!Number.isInteger(d.act) || d.act < 1 || d.act > 5) r.add(d.id, `act = ${d.act} (1~5)`);
      d.props.forEach((p, i) => {
        r.ref(d.id, `props[${i}].prop`, k.ref('props', 'prop'), p.prop);
        r.num(d.id, `props[${i}].density`, p.density, 0);
      });
      if (d.spawns.length === 0) r.add(d.id, 'spawns 가 비어 있다');
      d.spawns.forEach((s, i) => {
        r.ref(d.id, `spawns[${i}].enemy`, k.ref('enemies', 'enemy'), s.enemy);
        r.num(d.id, `spawns[${i}].cost`, s.cost, 0, true);
        r.num(d.id, `spawns[${i}].weight`, s.weight, 0, true);
        if (s.nodes && !(s.nodes[0] <= s.nodes[1])) r.add(d.id, `spawns[${i}].nodes 는 [부터, 까지] 순이어야 한다`);
        if (s.role === 'leader' && k.find('enemies', s.enemy)?.noLeader === true) r.add(d.id, `spawns[${i}] "${s.enemy}" 은(는) 대장이 될 수 없는 닭인데 role 이 leader 다`);
        const rank = (s as { rank?: unknown }).rank;
        if (rank !== undefined && rank !== 'heir') r.add(d.id, `spawns[${i}].rank "${String(rank)}" 은(는) 'heir' 만 된다`);
      });
      // 첫 길목부터 무리를 짤 수 있어야 한다
      const first = d.spawns.filter((s) => s.nodes === undefined || s.nodes[0] <= 0);
      if (first.length === 0) r.add(d.id, '첫 길목(nodes 0)에 나올 닭이 없다');
      else if (!first.some((s) => s.role !== 'leader')) r.add(d.id, '첫 길목에 졸개로 나올 닭이 없다');
      d.elites.forEach((e, i) => {
        r.ref(d.id, `elites[${i}]`, k.ref('enemies', 'enemy'), e);
        const def = k.find('enemies', e);
        if (def && def.tier !== 'elite') r.add(d.id, `elites[${i}] "${e}" 의 tier 가 elite 가 아니다 (${def.tier})`);
      });
      if (d.bosses.length === 0) r.add(d.id, 'bosses 가 비어 있다');
      d.bosses.forEach((b, i) => r.ref(d.id, `bosses[${i}]`, k.ref('bosses', 'boss'), b));
      for (const key of ['w', 'h'] as const) {
        const range = d.arena[key];
        if (!(range[0] >= 600) || !(range[0] <= range[1])) r.add(d.id, `arena.${key} = [${range.join(', ')}]. [최소, 최대] 순이고 600 이상이어야 한다`);
      }
      if (!Number.isInteger(d.jangdan) || d.jangdan < 0 || d.jangdan > 4) r.add(d.id, `jangdan = ${d.jangdan} (0~4)`);
      r.vocabulary(d.id, d);
    }
    out['경'] = r.problems;
  }

  // 사건
  {
    const r = new Report('사건');
    const outcome = (id: string, at: string, outs: EventOutcome[]): void => {
      outs.forEach((o, i) => {
        const here = `${at}[${i}](${o.type})`;
        if (o.type === 'card') {
          r.ref(id, `${here}.id`, k.ref('cards', 'card'), o.id);
          if (o.rank !== undefined && !RANKS.includes(o.rank)) r.add(id, `${here}.rank "${o.rank}" 은(는) 없는 급이다`);
          if (o.suit !== undefined && !SUITS.includes(o.suit)) r.add(id, `${here}.suit "${o.suit}" 은(는) 없는 기운이다`);
        } else if (o.type === 'mods') {
          r.mods(id, `${here}.mods`, o.mods);
          r.text(id, `${here}.note`, o.note, LINE);
        } else if (o.type === 'lore') {
          if (k.count('lores') > 0) r.ref(id, `${here}.id`, k.ref('lores', 'lore'), o.id);
        } else if (o.type === 'fight') {
          const enemy = (o as { enemy?: string }).enemy;
          r.ref(id, `${here}.enemy`, k.ref('enemies', 'enemy'), enemy);
        } else if (o.type === 'chance') {
          if (!(o.p > 0 && o.p < 1)) r.add(id, `${here}.p = ${o.p} (0 과 1 사이)`);
          outcome(id, `${here}.win`, o.win);
          outcome(id, `${here}.lose`, o.lose);
          const more = o as { winAfter?: LText; loseAfter?: LText };
          r.text(id, `${here}.winAfter`, more.winAfter, LORE_LINE, false);
          r.text(id, `${here}.loseAfter`, more.loseAfter, LORE_LINE, false);
        }
      });
    };
    for (const d of list('events')) {
      r.text(d.id, 'title', d.title, 16);
      r.lines(d.id, 'body', d.body, 3, LORE_LINE, true);
      if (!d.icon || typeof d.icon.motif !== 'string' || d.icon.motif === '') r.add(d.id, 'icon.motif 가 없다');
      if (!Array.isArray(d.choices) || d.choices.length === 0) r.add(d.id, 'choices 가 비어 있다');
      (d.choices ?? []).forEach((c, i) => {
        r.text(d.id, `choices[${i}].label`, c.label, 16);
        r.text(d.id, `choices[${i}].hint`, c.hint, 20, false);
        r.text(d.id, `choices[${i}].after`, c.after, LORE_LINE, false);
        if (c.cost !== undefined) r.num(d.id, `choices[${i}].cost`, c.cost, 0);
        const needs = (c as { needs?: unknown }).needs;
        if (needs !== undefined && needs !== 'card') r.add(d.id, `choices[${i}].needs "${String(needs)}" 은(는) 'card' 만 된다`);
        outcome(d.id, `choices[${i}].outcome`, c.outcome);
      });
      r.vocabulary(d.id, d);
    }
    out['사건'] = r.problems;
  }

  // 이야기 · 도감
  {
    const r = new Report('이야기');
    for (const d of list('stories')) {
      r.lines(d.id, 'lines', d.lines, 5, LORE_LINE, true);
      const m = /^(intro|act:\d+|dawn:\d+|win:\d+|boss:(.+)|char:(.+))$/.exec(d.when);
      if (m === null) r.add(d.id, `when "${d.when}" 은(는) 약속된 꼴이 아니다 (intro · act:N · boss:<id> · dawn:N · win:N · char:<id>)`);
      else if (m[2] !== undefined) r.ref(d.id, 'when', k.ref('bosses', 'boss'), m[2]);
      else if (m[3] !== undefined) r.ref(d.id, 'when', k.ref('characters', 'character'), m[3]);
      r.vocabulary(d.id, d);
    }
    for (const d of list('lores')) {
      const id = `도감 ${d.id}`;
      r.text(id, 'title', d.title, 16);
      r.lines(id, 'lines', d.lines, 5, LORE_LINE, true);
      if (!d.when || typeof d.when.counter !== 'string' || !(d.when.gte > 0)) r.add(id, 'when 은 { counter, gte > 0 } 이어야 한다');
      else {
        const p = counterProblem(d.when.counter, k, raised);
        if (p !== null) r.add(id, `when.counter: ${p}`);
      }
      r.vocabulary(id, d);
    }
    out['이야기'] = r.problems;
  }

  // 변덕 · 살림 · 업적
  {
    const r = new Report('굴');
    const flags = env.flags ?? RUN_FLAGS;
    for (const d of list('mutators')) {
      const id = `변덕 ${d.id}`;
      r.described(id, d);
      if (d.kind === 'depth' && !(Number.isInteger(d.depth) && d.depth! >= 1 && d.depth! <= 20)) r.add(id, `kind 가 depth 면 depth 는 1~20 이어야 한다 (지금 ${d.depth})`);
      if (d.kind === 'whim' && typeof d.bounty !== 'number') r.add(id, 'kind 가 whim 이면 bounty 가 있어야 한다');
      unlock(r, id, k, (d as { unlock?: string }).unlock);
      if (typeof d.apply !== 'function') r.add(id, 'apply 가 없다');
      else {
        const { names, threw } = mutatorFlags(d);
        if (threw !== null) r.add(id, `apply 가 기본 판 설정에서 던졌다: ${threw}`);
        for (const f of names) if (!flags.includes(f)) r.add(id, `깃발 "${f}" 은(는) 엔진이 모르는 이름이다 (RUN_FLAGS: ${flags.join(' · ')})`);
      }
      r.vocabulary(id, d);
    }
    const perks = env.perks ?? PERKS;
    for (const d of list('upgrades')) {
      const id = `살림 ${d.id}`;
      r.described(id, d);
      r.num(id, 'maxRank', d.maxRank, 1);
      if (d.requires) r.ref(id, 'requires.id', k.ref('upgrades', 'metaUpgrade'), d.requires.id);
      if (d.mods === undefined && d.perk === undefined) r.add(id, 'mods 도 perk 도 없다');
      if (d.mods !== undefined) for (let n = 1; n <= d.maxRank; n++) r.mods(id, `mods(${n})`, d.mods(n));
      if (d.perk !== undefined) {
        const p = perkProblem(d.perk, perks);
        if (p !== null) r.add(id, p);
      }
      for (let n = 0; n < d.maxRank; n++) {
        const c = d.cost(n);
        if (!(c > 0) || !Number.isFinite(c)) r.add(id, `cost(${n}) = ${c} (0 보다 커야 한다)`);
      }
      r.vocabulary(id, d);
    }
    for (const d of list('achievements')) {
      const id = `업적 ${d.id}`;
      r.described(id, d);
      if (!d.goal || typeof d.goal.counter !== 'string' || !(d.goal.gte > 0)) r.add(id, 'goal 은 { counter, gte > 0 } 이어야 한다');
      else {
        const p = counterProblem(d.goal.counter, k, raised);
        if (p !== null) r.add(id, `goal.counter: ${p}`);
      }
      r.vocabulary(id, d);
    }
    out['굴'] = r.problems;
  }

  /**
   * 없는 도안 이름은 물음표로 그려진다(src/render/icons 의 FALLBACK_MOTIF). 판은 돌아가지만 고르는 화면에서 바로 티가 난다.
   */
  if (env.motif !== undefined) {
    const has = env.motif;
    const r = new Report('도안');
    const motif = (id: string, field: string, icon: { motif?: unknown } | undefined): void => {
      const name = icon?.motif;
      // 비어 있는 것은 종류별 검사가 이미 말한다
      if (typeof name !== 'string' || name === '') return;
      if (!has(name)) r.add(id, `${field} "${name}" 은(는) 그려 둔 도안이 아니다 (src/render/icons/motifs 에 있는 이름을 쓴다)`);
    };
    for (const d of list('weapons')) motif(`연장 ${d.id}`, 'icon.motif', d.icon);
    for (const d of list('skills')) motif(`재주 ${d.id}`, 'icon.motif', d.icon);
    for (const d of list('cards')) motif(`패 ${d.id}`, 'icon.motif', d.icon);
    for (const d of list('characters')) motif(`밤손님 ${d.id}`, 'active.icon.motif', d.active?.icon);
    for (const d of list('events')) motif(`사건 ${d.id}`, 'icon.motif', d.icon);
    for (const d of list('upgrades')) motif(`살림 ${d.id}`, 'icon.motif', d.icon);
    out['도안'] = r.problems;
  }

  if (env.sources !== undefined) out['소스'] = checkSources(env.sources, k, env);
  return out;
}

/**
 * 함수 안에 적힌 것은 정의를 훑어서는 보이지 않는다(연장의 fire, 우두머리의 무늬 · 대사).
 * 그래서 소스 글자를 직접 본다: ko 글, proj · enemy 로 가리킨 id, spawn · summon 에 넘긴 id, 수식어,
 * 소리(fx('sfx', …, { str })) · 연출 이름(fx('<이름>', …)), import 하는 곳, Math.random · Date.now.
 */
/** 탄 id 의 꼴: p.x · eb.x · cp.x, 시험 예시면 앞에 guide- 같은 이름이 붙는다 */
const PROJ_ID = /(['"`])((?:[a-z0-9]+-)?(?:p|eb|cp)\.[A-Za-z0-9_.-]+)\1/g;

/** 콘텐츠가 값으로 import 해도 되는 엔진 모듈. 그 밖의 @/sim/* 는 엔진 속이라 ctx 를 건너뛰게 된다 */
const SIM_OK = ['@/sim/registry', '@/sim/types'];

function checkSources(sources: Readonly<Record<string, string>>, k: Known, env: GateEnv): string[] {
  const problems: string[] = [];
  const say = (file: string, line: number, what: string): void => {
    problems.push(`[${file.replace(/^.*?content\//, '')}:${line}] ${what}`);
  };
  const lineOf = (src: string, at: number): number => src.slice(0, at).split('\n').length;
  const projs = k.ref('projectiles', 'projectile');
  const enemies = k.ref('enemies', 'enemy');
  const allies = k.ref('allies', 'ally');
  const affixes = k.ref('affixes', 'affix');
  for (const [file, src] of Object.entries(sources)) {
    if (file.endsWith('/index.ts') || file.endsWith('/_lib/gate.ts')) continue;
    // 파일 안의 글자 상수 (const SHOT = 'p.x'). 이름으로 넘긴 id 도 이것으로 풀어 본다
    const consts = new Map<string, string>();
    for (const m of src.matchAll(/\bconst\s+([A-Za-z_$][\w$]*)\s*(?::\s*string\s*)?=\s*(['"])([^'"\n]+)\2/g)) consts.set(m[1]!, m[3]!);
    /** key: 뒤의 글자 또는 상수 이름. 상수가 아닌 이름(변수 · 식)은 보지 않는다 */
    const scan = (re: RegExp, each: (value: string, line: number) => void): void => {
      for (const m of src.matchAll(re)) {
        const lit = m[2];
        const value = lit !== undefined ? lit : consts.get(m[3] ?? '');
        if (value !== undefined) each(value, lineOf(src, m.index ?? 0));
      }
    };
    const arg = (head: string): RegExp => new RegExp(`${head}\\s*(?:(['"])([^'"\\n]+)\\1|([A-Za-z_$][\\w$]*)\\b(?!\\s*[.([]))`, 'g');

    for (const m of src.matchAll(/\bko:\s*(['"`])((?:(?!\1)[^\\\n]|\\.)*)\1/g)) {
      const text = m[2]!;
      if (text.includes('${')) continue;
      const line = lineOf(src, m.index ?? 0);
      for (const p of textProblems(text)) say(file, line, p);
      if (/\\[nrt]/.test(text)) say(file, line, `글 안에 줄바꿈 · 탭이 있다. 한 줄씩 따로 적는다: "${text}"`);
      // 대사(bark · say)는 한 줄 34자, 그 밖에 함수 안에 적은 글은 가장 긴 칸(도감 뒷이야기 40자)을 넘지 못한다
      const spoken = /\.(?:bark|say)\(\s*\{\s*$/.test(src.slice(Math.max(0, (m.index ?? 0) - 40), m.index ?? 0));
      const max = spoken ? LINE : LORE_LINE;
      const n = len(text);
      if (n > max) say(file, line, `${spoken ? '대사' : '글'}가 ${n}자다 (최대 ${max}자): "${text}"`);
    }
    scan(arg('\\bproj:'), (id, line) => {
      if (!projs.has(id)) say(file, line, `proj 가 가리키는 탄 "${id}" 이(가) 없다`);
    });
    // 탄 id 꼴의 글자는 어디에 있든(배열 · 표) 있는 탄이어야 한다
    for (const m of src.matchAll(PROJ_ID)) {
      const id = m[2]!;
      if (!projs.has(id) && !new RegExp(`proj:\\s*(['"])${id.replace(/[.]/g, '\\.')}\\1`).test(src)) say(file, lineOf(src, m.index ?? 0), `탄 id 꼴의 "${id}" 이(가) 없는 탄이다`);
    }
    scan(arg('\\benemy:'), (id, line) => {
      if (!enemies.has(id)) say(file, line, `enemy 가 가리키는 닭 "${id}" 이(가) 없다`);
    });
    scan(arg('\\.spawn\\(\\s*'), (id, line) => {
      if (!enemies.has(id)) say(file, line, `spawn 에 넘긴 닭 "${id}" 이(가) 없다`);
    });
    scan(arg('\\.summon\\(\\s*'), (id, line) => {
      if (!allies.has(id)) say(file, line, `summon 에 넘긴 아군 "${id}" 이(가) 없다`);
    });
    for (const m of src.matchAll(/\baffixes:\s*\[([^\]\n]*)\]/g)) {
      const line = lineOf(src, m.index ?? 0);
      for (const q of m[1]!.matchAll(/(['"])([^'"\n]+)\1/g)) if (!affixes.has(q[2]!)) say(file, line, `affixes 의 수식어 "${q[2]}" 이(가) 없다`);
    }
    if (env.sound !== undefined) {
      const sound = env.sound;
      // 부름이 끝나는 ; 까지를 본다(인자 안의 괄호에 걸려 멈추지 않게)
      for (const m of src.matchAll(/\.fx\(\s*(['"])sfx\1([^;]*)/g)) {
        const hit = /\bstr:\s*(?:(['"])([^'"\n]+)\1|([A-Za-z_$][\w$]*))/.exec(m[2]!);
        const name = hit === null ? undefined : (hit[2] ?? consts.get(hit[3] ?? ''));
        const line = lineOf(src, m.index ?? 0);
        if (hit === null) say(file, line, "fx('sfx') 에 소리 이름(str)이 없다");
        else if (name !== undefined && !sound(name)) say(file, line, `sfx 가 부른 소리 "${name}" 이(가) 없다 (src/audio/sounds 의 이름)`);
      }
    }
    if (env.fx !== undefined) {
      const fx = env.fx;
      for (const m of src.matchAll(/\.fx\(\s*(['"])([^'"\n]+)\1/g)) {
        if (!fx(m[2]!)) say(file, lineOf(src, m.index ?? 0), `연출 "${m[2]}" 이(가) 없다 (CORE_FX 나 src/render/fx 에 등록된 이름)`);
      }
    }
    for (const m of src.matchAll(/^\s*import\s+(type\s+)?[^;]*?from\s+(['"])([^'"]+)\2/gm)) {
      const from = m[3]!;
      const typeOnly = m[1] !== undefined;
      const ok =
        from.startsWith('.') ||
        from.startsWith('@/content/') ||
        SIM_OK.includes(from) ||
        from.startsWith('@/core/') ||
        from === '@/render/palette' ||
        (typeOnly && from === '@/render/look');
      if (!ok) say(file, lineOf(src, m.index ?? 0), `"${from}" 을(를) import 한다 (콘텐츠는 @/sim/registry · @/sim/types · @/core · @/content · @/render/palette, 타입만 @/render/look)`);
    }
    if (/\bMath\.random\b|\bDate\.now\b|\bperformance\.now\b/.test(src)) say(file, 1, 'Math.random · Date.now 를 쓴다. 난수는 ctx.rng, 시간은 ctx.time');
  }
  return problems;
}
