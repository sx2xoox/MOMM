/**
 * 콘텐츠의 문지기. src/content 에 있는 모든 정의가 지켜야 하는 것을 검사한다:
 * 글 길이(DESIGN.md 4장) · 쓰지 않는 말(3·4장) · 이모지 · 가리키는 id 가 실제로 있는가 · 그려 둔 도안인가 · 전조 최소 시간 · 꼴(단계 4줄, 끗·급, 우두머리 단계).
 *
 * 실패하면 "[종류 id] 무엇이 어떻게 틀렸는가"를 전부 모아 한 번에 보여 준다.
 * 글자 수는 바이트가 아니라 글자(코드 포인트)로 센다. 띄어쓰기와 문장 부호도 한 글자다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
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
import { icons } from '@/render/icons';
import { BASE_STATS } from '@/sim/types';
import type { Described, EventOutcome, LText, StatMod } from '@/sim/types';

// ── 규칙 ────────────────────────────────────────────────────────────────────

const NAME = 10;
const LINE = 34;
const LORE_LINE = 40;
const MIN_WINDUP = 0.35;
/** 우두머리의 무늬가 덮어야 하는 거리. 싸움터에서 서로 이보다 멀어질 일은 드물다 */
const FAR = 1000;

/** 화면에 쓰지 않는 말. 앞쪽은 DESIGN.md 4장(광고 문구·번역투·영어 게임 용어), 뒤쪽은 3장 표의 "쓰지 않는 말" 가운데 다른 낱말에 섞여 들지 않는 것 */
const BANNED = [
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

  ref(id: string, field: string, reg: { has(id: string): boolean; kind: string }, target: string | undefined): void {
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

  /**
   * 정의 안의 모든 글(LText 꼴의 객체)을 찾아 쓰지 않는 말·이모지·멋부린 문장 부호를 본다.
   * 함수 안에 적힌 글(대사 등)은 아래 "소스에 적힌 글" 검사가 따로 본다.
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

  check(): void {
    expect(this.problems, this.problems.join('\n')).toEqual([]);
  }
}

function textProblems(ko: string): string[] {
  const out: string[] = [];
  for (const w of BANNED) if (ko.includes(w)) out.push(`쓰지 않는 말 "${w}": "${ko}"`);
  if (EMOJI.test(ko)) out.push(`이모지가 있다: "${ko}"`);
  if (ko.includes('—')) out.push(`줄표(—)로 끊어 쳤다: "${ko}"`);
  if (ko.includes('…') || ko.includes('...')) out.push(`말줄임표가 있다: "${ko}"`);
  return out;
}

function awaken(r: Report, id: string, a: { requires: string; name: LText; desc: LText } | undefined): void {
  if (a === undefined) return;
  r.ref(id, 'awaken.requires', Cards, a.requires);
  r.text(id, 'awaken.name', a.name, NAME);
  r.text(id, 'awaken.desc', a.desc, LINE);
}

function levels(r: Report, id: string, list: Array<{ desc: LText }> | undefined): void {
  if (!Array.isArray(list) || list.length !== 4) {
    r.add(id, `levels 는 2~5단계의 설명 4줄이어야 한다 (지금 ${Array.isArray(list) ? list.length : 0}줄)`);
    return;
  }
  list.forEach((l, i) => r.text(id, `levels[${i}].desc (${i + 2}단계)`, l.desc, LINE));
}

function unlock(r: Report, id: string, u: string | undefined): void {
  // 업적이 하나라도 등록된 뒤부터는 해금 조건이 실제 업적을 가리켜야 한다
  if (u !== undefined && Achievements.all().length > 0) r.ref(id, 'unlock', Achievements, u);
}

function statuses(r: Report, id: string, field: string, list: Array<{ id: string; power: number; duration: number; chance?: number }> | undefined): void {
  if (list === undefined) return;
  list.forEach((s, i) => {
    if (!STATUSES.includes(s.id)) r.add(id, `${field}[${i}].id "${s.id}" 은(는) 없는 상태이상이다`);
    r.num(id, `${field}[${i}].duration`, s.duration, 0, true);
    if (s.chance !== undefined && (s.chance <= 0 || s.chance > 1)) r.add(id, `${field}[${i}].chance = ${s.chance} (0 초과 1 이하)`);
  });
}

// ── 종류별 검사 ─────────────────────────────────────────────────────────────

describe('콘텐츠 규칙', () => {
  it('콘텐츠가 등록되어 있다', () => {
    expect(Characters.all().length, '밤손님이 하나도 없다').toBeGreaterThan(0);
    expect(Weapons.all().length, '연장이 하나도 없다').toBeGreaterThan(0);
    expect(Enemies.all().length, '닭이 하나도 없다').toBeGreaterThan(0);
    expect(Biomes.all().length, '경이 하나도 없다').toBeGreaterThan(0);
  });

  it('탄', () => {
    const r = new Report('탄');
    for (const d of Projectiles.all()) {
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
      // 0 이면 틱마다 맞힌다 — 적은 사람의 뜻이 아닐 것이다
      if (d.rehit !== undefined) r.num(d.id, 'rehit', d.rehit, 0.05);
      r.vocabulary(d.id, d);
    }
    r.check();
  });

  it('연장', () => {
    const r = new Report('연장');
    for (const d of Weapons.all()) {
      r.described(d.id, d);
      levels(r, d.id, d.levels);
      awaken(r, d.id, d.awaken);
      unlock(r, d.id, d.unlock);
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
      if (typeof d.fire !== 'function') r.add(d.id, 'fire 가 없다');
      if (!d.icon || typeof d.icon.motif !== 'string' || d.icon.motif === '') r.add(d.id, 'icon.motif 가 없다');
      if (typeof d.held !== 'string' || d.held === '') r.add(d.id, 'held 가 없다');
      r.vocabulary(d.id, d);
    }
    r.check();
  });

  it('재주', () => {
    const r = new Report('재주');
    for (const d of Skills.all()) {
      r.described(d.id, d);
      levels(r, d.id, d.levels);
      awaken(r, d.id, d.awaken);
      unlock(r, d.id, d.unlock);
      r.num(d.id, 'cooldown', d.cooldown, 0);
      if (!ELEMENTS.includes(d.element)) r.add(d.id, `element "${d.element}" 은(는) 없는 기운이다`);
      if (d.suit !== undefined && !SUITS.includes(d.suit)) r.add(d.id, `suit "${d.suit}" 은(는) 없는 기운이다`);
      if (d.cooldown > 0 && typeof d.cast !== 'function') r.add(d.id, 'cooldown 이 0 보다 큰데 cast 가 없다');
      if (d.cooldown === 0 && typeof d.update !== 'function') r.add(d.id, 'cooldown 이 0 인데(늘 켜진 재주) update 가 없다');
      if (!d.icon || typeof d.icon.motif !== 'string' || d.icon.motif === '') r.add(d.id, 'icon.motif 가 없다');
      r.vocabulary(d.id, d);
    }
    r.check();
  });

  it('패', () => {
    const r = new Report('패');
    for (const d of Cards.all()) {
      r.described(d.id, d);
      unlock(r, d.id, d.unlock);
      if (!SUITS.includes(d.suit)) r.add(d.id, `suit "${d.suit}" 은(는) 없는 기운이다 (${SUITS.join(' · ')})`);
      if (!RANKS.includes(d.rank)) r.add(d.id, `rank "${d.rank}" 은(는) 없는 급이다 (${RANKS.join(' · ')})`);
      if (d.maxStacks !== undefined && (!Number.isInteger(d.maxStacks) || d.maxStacks < 1)) r.add(d.id, `maxStacks = ${d.maxStacks} (1 이상의 정수)`);
      if (!d.icon || typeof d.icon.motif !== 'string' || d.icon.motif === '') r.add(d.id, 'icon.motif 가 없다');
      if (d.mods === undefined && d.hooks === undefined) r.add(d.id, 'mods 도 hooks 도 없다 — 아무 일도 하지 않는 패다');
      if (d.mods !== undefined) {
        const max = d.maxStacks ?? { pi: 5, tti: 3, kkut: 2, gwang: 1 }[d.rank] ?? 1;
        for (let n = 1; n <= max; n++) r.mods(d.id, `mods(${n})`, d.mods(n));
      }
      r.vocabulary(d.id, d);
    }
    r.check();
  });

  it('족보', () => {
    const r = new Report('족보');
    for (const d of Sets.all()) {
      r.described(d.id, d);
      if ('cards' in d.need) {
        if (d.need.cards.length < 2) r.add(d.id, 'need.cards 는 패 두 장 이상이어야 한다');
        d.need.cards.forEach((c, i) => r.ref(d.id, `need.cards[${i}]`, Cards, c));
      } else {
        if (!SUITS.includes(d.need.suit)) r.add(d.id, `need.suit "${d.need.suit}" 은(는) 없는 기운이다`);
        if (!Number.isInteger(d.need.count) || d.need.count < 2) r.add(d.id, `need.count = ${d.need.count} (2 이상의 정수)`);
      }
      if (d.mods === undefined && d.hooks === undefined) r.add(d.id, 'mods 도 hooks 도 없다');
      r.mods(d.id, 'mods', d.mods);
      r.vocabulary(d.id, d);
    }
    r.check();
  });

  it('아군', () => {
    const r = new Report('아군');
    for (const d of Allies.all()) {
      r.text(d.id, 'name', d.name, NAME);
      r.num(d.id, 'radius', d.radius, 0, true);
      r.num(d.id, 'life', d.life, 0, true);
      if (d.tauntRange !== undefined) r.num(d.id, 'tauntRange', d.tauntRange, 0, true);
      if ((d.tauntRange !== undefined || d.tauntFilter !== undefined) && d.taunt !== true) r.add(d.id, 'tauntRange·tauntFilter 는 taunt 가 true 일 때만 뜻이 있다');
      if (typeof d.brain !== 'function') r.add(d.id, 'brain 이 없다');
      r.vocabulary(d.id, d);
    }
    r.check();
  });

  it('밤손님', () => {
    const r = new Report('밤손님');
    for (const d of Characters.all()) {
      r.text(d.id, 'name', d.name, NAME);
      r.text(d.id, 'epithet', d.epithet, 14);
      r.lines(d.id, 'blurb', d.blurb, 2, LINE, true);
      r.ref(d.id, 'weapon', Weapons, d.weapon);
      d.altWeapons?.forEach((w, i) => r.ref(d.id, `altWeapons[${i}]`, Weapons, w));
      r.ref(d.id, 'startSkill', Skills, d.startSkill);
      d.startCards?.forEach((c, i) => r.ref(d.id, `startCards[${i}]`, Cards, c));
      unlock(r, d.id, d.unlock);
      if (d.base) for (const k of Object.keys(d.base)) if (!(k in BASE_STATS)) r.add(d.id, `base.${k} 은(는) 없는 스탯이다`);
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
      r.vocabulary(d.id, d);
    }
    r.check();
  });

  it('닭', () => {
    const r = new Report('닭');
    for (const d of Enemies.all()) {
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
      if (d.resist) for (const k of Object.keys(d.resist)) if (!ELEMENTS.includes(k)) r.add(d.id, `resist.${k} 은(는) 없는 기운이다`);
      (d.attacks ?? []).forEach((a, i) => {
        const at = `attacks[${i}](${a.kind})`;
        // 닭의 공격에는 반드시 전조가 있다
        if (!(a.windup >= MIN_WINDUP)) r.add(d.id, `${at}.windup = ${a.windup} — 전조는 ${MIN_WINDUP}초 이상이어야 한다`);
        r.num(d.id, `${at}.cooldown`, a.cooldown, 0, true);
        if (a.range && !(a.range[0] <= a.range[1])) r.add(d.id, `${at}.range 는 [최소, 최대] 순이어야 한다`);
        switch (a.kind) {
          case 'shoot':
            r.ref(d.id, `${at}.pattern.proj`, Projectiles, a.pattern.proj);
            r.num(d.id, `${at}.pattern.count`, a.pattern.count, 1);
            r.num(d.id, `${at}.pattern.speed`, a.pattern.speed, 0);
            statuses(r, d.id, `${at}.pattern.status`, a.pattern.status);
            break;
          case 'summon':
            r.ref(d.id, `${at}.enemy`, Enemies, a.enemy);
            r.num(d.id, `${at}.count`, a.count, 1);
            // 끝없이 불어나면 섬멸이 끝나지 않는다
            if (a.max !== undefined) r.num(d.id, `${at}.max`, a.max, 1);
            break;
          case 'lay':
            r.ref(d.id, `${at}.enemy`, Enemies, a.enemy);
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
    r.check();
  });

  it('수식어', () => {
    const r = new Report('수식어');
    for (const d of Affixes.all()) {
      r.text(d.id, 'name', d.name, 5);
      r.text(d.id, 'desc', d.desc, LINE);
      for (const k of ['hpMul', 'speedMul', 'damageMul', 'scaleMul'] as const) if (d[k] !== undefined) r.num(d.id, k, d[k], 0, true);
      r.vocabulary(d.id, d);
    }
    r.check();
  });

  it('우두머리', () => {
    const r = new Report('우두머리');
    for (const d of Bosses.all()) {
      r.text(d.id, 'name', d.name, NAME);
      r.text(d.id, 'title', d.title, 16);
      r.lines(d.id, 'intro', d.intro, 2, 24, true);
      r.text(d.id, 'outro', d.outro, LINE, false);
      r.text(d.id, 'blurb', d.blurb, LINE);
      r.lines(d.id, 'lore', d.lore, 3, LORE_LINE);
      unlock(r, d.id, d.unlock);
      r.num(d.id, 'hp', d.hp, 0, true);
      r.num(d.id, 'speed', d.speed, 0);
      r.num(d.id, 'radius', d.radius, 0, true);
      r.num(d.id, 'touch', d.touch, 0);
      if (![0, 1, 2, 3, 4, 5].includes(d.act)) r.add(d.id, `act = ${d.act} (0~5)`);
      if (!d.bar || len(d.bar.seal ?? '') !== 1) r.add(d.id, `bar.seal 은 한 글자여야 한다: "${d.bar?.seal}"`);
      if (d.resist) for (const k of Object.keys(d.resist)) if (!ELEMENTS.includes(k)) r.add(d.id, `resist.${k} 은(는) 없는 기운이다`);
      const ph = d.phases;
      if (!Array.isArray(ph) || ph.length === 0) {
        r.add(d.id, 'phases 가 비어 있다');
      } else {
        for (let i = 0; i < ph.length; i++) {
          const p = ph[i];
          const at = `phases[${i}]`;
          if (i > 0 && !(p.until < ph[i - 1].until)) r.add(d.id, `${at}.until = ${p.until} — 앞 단계(${ph[i - 1].until})보다 작아야 한다`);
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
        if (ph[ph.length - 1].until !== 0) r.add(d.id, `마지막 단계의 until 은 0 이어야 한다 (지금 ${ph[ph.length - 1].until})`);
      }
      r.vocabulary(d.id, d);
    }
    r.check();
  });

  it('소품', () => {
    const r = new Report('소품');
    for (const d of Props.all()) {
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
      r.vocabulary(d.id, d);
    }
    r.check();
  });

  it('경', () => {
    const r = new Report('경');
    for (const d of Biomes.all()) {
      r.text(d.id, 'name', d.name, NAME);
      r.text(d.id, 'place', d.place, 16);
      if (!Number.isInteger(d.act) || d.act < 1 || d.act > 5) r.add(d.id, `act = ${d.act} (1~5)`);
      d.props.forEach((p, i) => {
        r.ref(d.id, `props[${i}].prop`, Props, p.prop);
        r.num(d.id, `props[${i}].density`, p.density, 0);
      });
      if (d.spawns.length === 0) r.add(d.id, 'spawns 가 비어 있다');
      d.spawns.forEach((s, i) => {
        r.ref(d.id, `spawns[${i}].enemy`, Enemies, s.enemy);
        r.num(d.id, `spawns[${i}].cost`, s.cost, 0, true);
        r.num(d.id, `spawns[${i}].weight`, s.weight, 0, true);
        if (s.nodes && !(s.nodes[0] <= s.nodes[1])) r.add(d.id, `spawns[${i}].nodes 는 [부터, 까지] 순이어야 한다`);
        if (s.role === 'leader' && Enemies.find(s.enemy)?.noLeader === true) r.add(d.id, `spawns[${i}] "${s.enemy}" 은(는) 대장이 될 수 없는 닭인데 role 이 leader 다`);
      });
      // 첫 길목부터 무리를 짤 수 있어야 한다
      const first = d.spawns.filter((s) => s.nodes === undefined || s.nodes[0] <= 0);
      if (first.length === 0) r.add(d.id, '첫 길목(nodes 0)에 나올 닭이 없다');
      else if (!first.some((s) => s.role !== 'leader')) r.add(d.id, '첫 길목에 졸개로 나올 닭이 없다');
      d.elites.forEach((e, i) => {
        r.ref(d.id, `elites[${i}]`, Enemies, e);
        const def = Enemies.find(e);
        if (def && def.tier !== 'elite') r.add(d.id, `elites[${i}] "${e}" 의 tier 가 elite 가 아니다 (${def.tier})`);
      });
      if (d.bosses.length === 0) r.add(d.id, 'bosses 가 비어 있다');
      d.bosses.forEach((b, i) => r.ref(d.id, `bosses[${i}]`, Bosses, b));
      for (const k of ['w', 'h'] as const) {
        const range = d.arena[k];
        if (!(range[0] >= 600) || !(range[0] <= range[1])) r.add(d.id, `arena.${k} = [${range.join(', ')}] — [최소, 최대] 순이고 600 이상이어야 한다`);
      }
      if (!Number.isInteger(d.jangdan) || d.jangdan < 0 || d.jangdan > 4) r.add(d.id, `jangdan = ${d.jangdan} (0~4)`);
      r.vocabulary(d.id, d);
    }
    r.check();
  });

  it('사건', () => {
    const r = new Report('사건');
    const outcome = (id: string, at: string, list: EventOutcome[]): void => {
      list.forEach((o, i) => {
        const here = `${at}[${i}](${o.type})`;
        if (o.type === 'card') {
          r.ref(id, `${here}.id`, Cards, o.id);
          if (o.rank !== undefined && !RANKS.includes(o.rank)) r.add(id, `${here}.rank "${o.rank}" 은(는) 없는 급이다`);
          if (o.suit !== undefined && !SUITS.includes(o.suit)) r.add(id, `${here}.suit "${o.suit}" 은(는) 없는 기운이다`);
        } else if (o.type === 'mods') {
          r.mods(id, `${here}.mods`, o.mods);
          r.text(id, `${here}.note`, o.note, LINE);
        } else if (o.type === 'lore') {
          if (Lores.all().length > 0) r.ref(id, `${here}.id`, Lores, o.id);
        } else if (o.type === 'chance') {
          if (!(o.p > 0 && o.p < 1)) r.add(id, `${here}.p = ${o.p} (0 과 1 사이)`);
          outcome(id, `${here}.win`, o.win);
          outcome(id, `${here}.lose`, o.lose);
        }
      });
    };
    for (const d of Events.all()) {
      r.text(d.id, 'title', d.title, 16);
      r.lines(d.id, 'body', d.body, 3, LORE_LINE, true);
      if (!d.icon || typeof d.icon.motif !== 'string' || d.icon.motif === '') r.add(d.id, 'icon.motif 가 없다');
      if (!Array.isArray(d.choices) || d.choices.length === 0) r.add(d.id, 'choices 가 비어 있다');
      (d.choices ?? []).forEach((c, i) => {
        r.text(d.id, `choices[${i}].label`, c.label, 16);
        r.text(d.id, `choices[${i}].hint`, c.hint, 20, false);
        r.text(d.id, `choices[${i}].after`, c.after, LORE_LINE, false);
        if (c.cost !== undefined) r.num(d.id, `choices[${i}].cost`, c.cost, 0);
        outcome(d.id, `choices[${i}].outcome`, c.outcome);
      });
      r.vocabulary(d.id, d);
    }
    r.check();
  });

  it('이야기 · 도감', () => {
    const r = new Report('이야기');
    for (const d of Stories.all()) {
      r.lines(d.id, 'lines', d.lines, 5, LORE_LINE, true);
      const m = /^(intro|act:\d+|dawn:\d+|win:\d+|boss:(.+)|char:(.+))$/.exec(d.when);
      if (m === null) r.add(d.id, `when "${d.when}" 은(는) 약속된 꼴이 아니다 (intro · act:N · boss:<id> · dawn:N · win:N · char:<id>)`);
      else if (m[2] !== undefined) r.ref(d.id, 'when', Bosses, m[2]);
      else if (m[3] !== undefined) r.ref(d.id, 'when', Characters, m[3]);
      r.vocabulary(d.id, d);
    }
    for (const d of Lores.all()) {
      r.text(`도감 ${d.id}`, 'title', d.title, 16);
      r.lines(`도감 ${d.id}`, 'lines', d.lines, 5, LORE_LINE, true);
      if (!d.when || typeof d.when.counter !== 'string' || !(d.when.gte > 0)) r.add(`도감 ${d.id}`, 'when 은 { counter, gte > 0 } 이어야 한다');
      r.vocabulary(`도감 ${d.id}`, d);
    }
    r.check();
  });

  it('변덕 · 살림 · 업적', () => {
    const r = new Report('굴');
    for (const d of Mutators.all()) {
      r.described(`변덕 ${d.id}`, d);
      if (d.kind === 'depth' && !(Number.isInteger(d.depth) && d.depth! >= 1 && d.depth! <= 20)) r.add(`변덕 ${d.id}`, `kind 가 depth 면 depth 는 1~20 이어야 한다 (지금 ${d.depth})`);
      if (d.kind === 'whim' && typeof d.bounty !== 'number') r.add(`변덕 ${d.id}`, 'kind 가 whim 이면 bounty 가 있어야 한다');
      if (typeof d.apply !== 'function') r.add(`변덕 ${d.id}`, 'apply 가 없다');
      r.vocabulary(`변덕 ${d.id}`, d);
    }
    for (const d of MetaUpgrades.all()) {
      r.described(`살림 ${d.id}`, d);
      r.num(`살림 ${d.id}`, 'maxRank', d.maxRank, 1);
      if (d.requires) r.ref(`살림 ${d.id}`, 'requires.id', MetaUpgrades, d.requires.id);
      if (d.mods === undefined && d.perk === undefined) r.add(`살림 ${d.id}`, 'mods 도 perk 도 없다');
      if (d.mods !== undefined) for (let n = 1; n <= d.maxRank; n++) r.mods(`살림 ${d.id}`, `mods(${n})`, d.mods(n));
      for (let n = 0; n < d.maxRank; n++) {
        const c = d.cost(n);
        if (!(c > 0) || !Number.isFinite(c)) r.add(`살림 ${d.id}`, `cost(${n}) = ${c} (0 보다 커야 한다)`);
      }
      r.vocabulary(`살림 ${d.id}`, d);
    }
    for (const d of Achievements.all()) {
      r.described(`업적 ${d.id}`, d);
      if (!d.goal || typeof d.goal.counter !== 'string' || !(d.goal.gte > 0)) r.add(`업적 ${d.id}`, 'goal 은 { counter, gte > 0 } 이어야 한다');
      r.vocabulary(`업적 ${d.id}`, d);
    }
    r.check();
  });

  /**
   * 없는 도안 이름은 물음표로 그려진다(src/render/icons 의 FALLBACK_MOTIF). 판은 돌아가지만 고르는 화면에서 바로 티가 난다.
   * 리그(rig · held · overlay)는 여기서 보지 않는다. 그림은 콘텐츠보다 늦게 붙고, 없으면 렌더 쪽이 대신 그리며 알린다.
   */
  it('도안', () => {
    const r = new Report('도안');
    const motif = (id: string, field: string, icon: { motif?: unknown } | undefined): void => {
      const name = icon?.motif;
      // 비어 있는 것은 종류별 검사가 이미 말한다
      if (typeof name !== 'string' || name === '') return;
      if (!icons.has(name)) r.add(id, `${field} "${name}" 은(는) 그려 둔 도안이 아니다 (src/render/icons/motifs 에 있는 이름을 쓴다)`);
    };
    for (const d of Weapons.all()) motif(`연장 ${d.id}`, 'icon.motif', d.icon);
    for (const d of Skills.all()) motif(`재주 ${d.id}`, 'icon.motif', d.icon);
    for (const d of Cards.all()) motif(`패 ${d.id}`, 'icon.motif', d.icon);
    for (const d of Characters.all()) motif(`밤손님 ${d.id}`, 'active.icon.motif', d.active?.icon);
    for (const d of Events.all()) motif(`사건 ${d.id}`, 'icon.motif', d.icon);
    for (const d of MetaUpgrades.all()) motif(`살림 ${d.id}`, 'icon.motif', d.icon);
    r.check();
  });

  /**
   * 함수 안에 적힌 것은 정의를 훑어서는 보이지 않는다(연장의 fire, 우두머리의 무늬·대사).
   * 그래서 소스 글자를 직접 본다: ko 글, proj·enemy 로 가리킨 id, spawn·summon 에 넘긴 id.
   */
  it('소스에 적힌 글과 id', () => {
    const sources = import.meta.glob('/src/content/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const problems: string[] = [];
    const say = (file: string, line: number, what: string): void => {
      problems.push(`[${file.replace('/src/content/', '')}:${line}] ${what}`);
    };
    const scan = (file: string, src: string, re: RegExp, each: (value: string, line: number) => void): void => {
      for (const m of src.matchAll(re)) {
        const line = src.slice(0, m.index).split('\n').length;
        each(m[2], line);
      }
    };
    for (const [file, src] of Object.entries(sources)) {
      if (file.endsWith('/index.ts')) continue;
      scan(file, src, /\bko:\s*(['"`])((?:(?!\1)[^\\\n]|\\.)*)\1/g, (text, line) => {
        if (text.includes('${')) return;
        for (const p of textProblems(text)) say(file, line, p);
      });
      scan(file, src, /\bproj:\s*(['"])([^'"\n]+)\1/g, (id, line) => {
        if (!Projectiles.has(id)) say(file, line, `proj 가 가리키는 탄 "${id}" 이(가) 없다`);
      });
      scan(file, src, /\benemy:\s*(['"])([^'"\n]+)\1/g, (id, line) => {
        if (!Enemies.has(id)) say(file, line, `enemy 가 가리키는 닭 "${id}" 이(가) 없다`);
      });
      scan(file, src, /\.spawn\(\s*(['"])([^'"\n]+)\1/g, (id, line) => {
        if (!Enemies.has(id)) say(file, line, `spawn 에 넘긴 닭 "${id}" 이(가) 없다`);
      });
      scan(file, src, /\.summon\(\s*(['"])([^'"\n]+)\1/g, (id, line) => {
        if (!Allies.has(id)) say(file, line, `summon 에 넘긴 아군 "${id}" 이(가) 없다`);
      });
      for (const m of src.matchAll(/\baffixes:\s*\[([^\]\n]*)\]/g)) {
        const line = src.slice(0, m.index).split('\n').length;
        for (const q of m[1].matchAll(/(['"])([^'"\n]+)\1/g)) if (!Affixes.has(q[2])) say(file, line, `affixes 의 수식어 "${q[2]}" 이(가) 없다`);
      }
      if (/\bMath\.random\b|\bDate\.now\b|\bperformance\.now\b/.test(src)) say(file, 1, 'Math.random · Date.now 를 쓴다 — 난수는 ctx.rng, 시간은 ctx.time');
    }
    expect(problems, problems.join('\n')).toEqual([]);
  });
});
