/**
 * 4. 패와 족보: 기준 구성(빈 밤손님 · 새총 3단계 · 단계 10, 치명타 켬)에 패 하나를 더했을 때 1초 피해가 얼마나 느는가.
 *  - 패마다 한 장과 끝까지 겹친 것. 과녁 하나와 느슨한 떼 여덟. 대본은 자리 셋 × 쏘는 법 둘 × 회피 쓰기/말기에서 가장 센 것.
 *  - 족보: 족보를 세우는 패를 다 쥔 것에서 기준과 그 패들 하나하나가 더한 몫을 뺀 것이 족보의 몫이다.
 *    끗 n 장 족보는 그 끗의 패를 등록소 차례로 n 장 고른다.
 *  - 짝 맞춤: 부엉이 숨죽인 한 발 + 등잔 밑 + 솔개 + 활 각성이 대장닭에 한 번에 넣는 피해. 삵의 회복이 한도(1초에 3)에 닿는가.
 * 과녁은 쓰러지지 않는다: 쓰러뜨림 · 대장 잡기 · 맞기에 걸린 패(못 먹어도 고, 판돈, 낙장불입…)는 0 으로 나온다.
 */
import { Cards, Characters, Enemies, Sets } from '@/sim/registry';
import { actHpMul } from '@/sim/run';
import type { CardDef } from '@/sim/types';
import { bestOf, buildDummyRig, pin, scriptedInput, type DummySetup, type FireStyle } from '../arena';
import { guestVariant } from '../probe';
import type { Section, SectionCtx, SectionOut } from '../section';
import { flagRow, num, pct, table, type FlagRow } from '../table';
import type { InputFrame } from '@/input/types';
import { DT } from '@/sim/types';

const SECONDS = 10;
const LEVEL = 10;
const REF_WEAPON = { id: 'saechong', level: 3 };
const STILL = [80, 160, 260];
const FIRES: FireStyle[] = [{ kind: 'hold' }, { kind: 'pulse', on: 1.2, off: 0.3 }];
/** 삵의 회복 한도 (sak.ts 의 FEED_CAP, roster §8) */
const SAK_FEED_CAP = 3;

function setups(cards: string[], targets: number): DummySetup[] {
  const out: DummySetup[] = [];
  for (const dash of [false, true])
    for (const fire of FIRES)
      for (const range of STILL) out.push({ weapon: REF_WEAPON, cards, targets, range, fire, dash, seconds: SECONDS, level: LEVEL, act: 2, seed: 19 });
  return out;
}

const base = new Map<number, number>();
function dps(cards: string[], targets: number): number {
  if (cards.length === 0) {
    const got = base.get(targets);
    if (got !== undefined) return got;
  }
  const v = bestOf(setups(cards, targets)).result.dps;
  if (cards.length === 0) base.set(targets, v);
  return v;
}

const maxStacks = (d: CardDef): number => d.maxStacks ?? { pi: 5, tti: 3, kkut: 2, gwang: 1 }[d.rank];

export interface CardRow {
  id: string;
  name: string;
  /** [한 장, 끝까지] × [한 마리, 떼] 가 더한 1초 피해 */
  one: [number, number];
  full: [number, number] | null;
  stacks: number;
  base: [number, number];
}

export function cardJob(args: { id: string }): CardRow {
  const d = Cards.get(args.id);
  const b: [number, number] = [dps([], 1), dps([], 8)];
  const one: [number, number] = [dps([d.id], 1) - b[0], dps([d.id], 8) - b[1]];
  const n = maxStacks(d);
  const many = Array.from({ length: n }, () => d.id);
  const full: [number, number] | null = n > 1 ? [dps(many, 1) - b[0], dps(many, 8) - b[1]] : null;
  return { id: d.id, name: d.name.ko, one, full, stacks: n, base: b };
}

/** 족보를 세우는 패 */
export function setCards(setId: string): string[] {
  const s = Sets.get(setId);
  if ('cards' in s.need) return s.need.cards.slice();
  const { suit, count } = s.need;
  const pool = Cards.all().filter((c) => c.suit === suit && c.special !== true && !c.id.startsWith('balance.'));
  const out: string[] = [];
  for (const c of pool) {
    for (let k = 0; k < maxStacks(c) && out.length < count; k++) out.push(c.id);
    if (out.length >= count) break;
  }
  return out;
}

export interface SetRow {
  id: string;
  name: string;
  cards: string[];
  /** 족보를 다 세운 것이 기준보다 더한 몫 [한 마리, 떼] */
  all: [number, number];
}

export function setJob(args: { id: string }): SetRow {
  const s = Sets.get(args.id);
  const cards = setCards(args.id);
  return { id: s.id, name: s.name.ko, cards, all: [dps(cards, 1) - dps([], 1), dps(cards, 8) - dps([], 8)] };
}

export interface ComboOut {
  label: string;
  dps: number;
  maxHit: number;
}

/** 부엉이 짝 맞춤: 한 마리 대장닭에 가장 큰 한 방 */
export function comboJob(args: { step: number }): ComboOut {
  const owl = Characters.has('bueongi') ? guestVariant('bueongi', {}) : undefined;
  const hwal5 = { id: 'hwal', level: 5 };
  const steps: Array<{ label: string; s: Partial<DummySetup> }> = [
    { label: '활 5단계 (빈 밤손님)', s: { weapon: hwal5 } },
    { label: '+ 부엉이 숨죽이기', s: { charId: owl, weapon: hwal5 } },
    { label: '+ 등잔 밑', s: { charId: owl, weapon: hwal5, cards: ['deungjanmit'] } },
    { label: '+ 솔개 두 장', s: { charId: owl, weapon: hwal5, cards: ['deungjanmit', 'solgae', 'solgae'] } },
    { label: '+ 활 각성', s: { charId: owl, weapon: { ...hwal5, awakened: true }, cards: ['deungjanmit', 'solgae', 'solgae'] } },
  ];
  const st = steps[args.step];
  let best = { dps: 0, maxHit: 0 };
  for (const fire of [{ kind: 'charge' }, { kind: 'charge', rest: 1.6 }] as FireStyle[])
    for (const range of [260, 400, 520])
      for (const dash of [false, true]) {
        const s: DummySetup = { targets: 1, range, fire, dash, seconds: 20, level: 30, act: 4, seed: 23, leader: true, dummyHpMul: 100, ...st.s, cards: (st.s.cards ?? []).filter((c) => Cards.has(c)) };
        const r = bestOf([s]).result;
        if (r.ledger.maxHit > best.maxHit) best = { dps: r.dps, maxHit: r.ledger.maxHit };
      }
  return { label: st.label, ...best };
}

/** 삵: 딱총을 코앞에서 쏠 때 1초에 낫는 체력 */
export function sakJob(args: { level: number }): number {
  if (!Characters.has('sak')) return NaN;
  const s: DummySetup = { charId: guestVariant('sak', { active: false }), weapon: { id: 'ttakchong', level: args.level }, targets: 8, range: 60, fire: { kind: 'hold' }, seconds: 20, seed: 29 };
  const rig = buildDummyRig(s);
  const frame: InputFrame = { mx: 0, my: 0, aim: 0, aimDist: 200, fire: false, dash: false, skill: false, interact: false };
  const ticks = Math.round(s.seconds / DT);
  const warm = Math.round(1.5 / DT);
  let healed = 0;
  for (let i = 0; i < warm + ticks; i++) {
    const p = rig.player;
    const half = p.maxHp / 2;
    p.hp = half;
    scriptedInput(rig, s, frame);
    rig.world.step([frame]);
    rig.world.fx.length = 0;
    if (i >= warm) healed += Math.max(0, p.hp - half);
    pin(rig, s);
  }
  return healed / s.seconds;
}

const COMBO_STEPS = 5;
const SAK_LEVELS = [1, 3, 5];

export const cardsSection: Section = {
  id: 'cards',
  title: '4. 패와 족보',
  async run(ctx: SectionCtx): Promise<SectionOut> {
    const cardIds = Cards.ids().filter((id) => !id.startsWith('balance.') && Cards.get(id).special !== true && (ctx.only === undefined || ctx.only.includes(id)));
    const setIds = Sets.ids().filter((id) => ctx.only === undefined || ctx.only.includes(id));
    const [cards, sets, combo, sak] = await Promise.all([
      ctx.pool.map<CardRow>('card', cardIds.map((id) => ({ id }))),
      ctx.pool.map<SetRow>('set', setIds.map((id) => ({ id }))),
      ctx.only === undefined ? ctx.pool.map<ComboOut>('combo', Array.from({ length: COMBO_STEPS }, (_, step) => ({ step }))) : Promise.resolve([]),
      ctx.only === undefined ? ctx.pool.map<number>('sak', SAK_LEVELS.map((level) => ({ level }))) : Promise.resolve([]),
    ]);
    ctx.log('패 다 쟀다');
    const b = cards[0]?.base ?? [dps([], 1), dps([], 8)];
    const single = new Map(cards.map((c) => [c.id, c]));
    const rows = cards
      .slice()
      .sort((x, y) => Math.max(y.one[0], y.one[1] / 4, y.full?.[0] ?? 0, (y.full?.[1] ?? 0) / 4) - Math.max(x.one[0], x.one[1] / 4, x.full?.[0] ?? 0, (x.full?.[1] ?? 0) / 4) || (x.id < y.id ? -1 : 1))
      .map((c) => [
        c.name,
        num(c.one[0]),
        pct(b[0] + c.one[0], b[0]),
        num(c.one[1]),
        pct(b[1] + c.one[1], b[1]),
        c.full === null ? '—' : `${c.stacks}장 ${num(c.full[0])} (${pct(b[0] + c.full[0], b[0])})`,
        c.full === null ? '—' : `${num(c.full[1])} (${pct(b[1] + c.full[1], b[1])})`,
      ]);
    const setRows = sets
      .slice()
      .map((s) => {
        let parts: [number, number] = [0, 0];
        for (const id of s.cards) {
          const c = single.get(id);
          if (c !== undefined) parts = [parts[0] + c.one[0], parts[1] + c.one[1]];
        }
        return { s, own: [s.all[0] - parts[0], s.all[1] - parts[1]] as [number, number] };
      })
      .sort((x, y) => y.own[0] + y.own[1] / 4 - (x.own[0] + x.own[1] / 4) || (x.s.id < y.s.id ? -1 : 1))
      .map(({ s, own }) => [s.name, s.cards.map((id) => Cards.find(id)?.name.ko ?? id).join(' · '), num(s.all[0]), num(s.all[1]), num(own[0]), num(own[1])]);
    const flags: FlagRow[] = [];
    const sakRows = sak.map((v, i) => {
      flags.push(flagRow('패', `삵 회복 (딱총 ${SAK_LEVELS[i]}단계 코앞)`, v, { range: [0, SAK_FEED_CAP * 1.05] }, '/초'));
      return [`딱총 ${SAK_LEVELS[i]}단계`, num(v, 2), String(SAK_FEED_CAP)];
    });
    const leaderHp = (act: number): string => {
      const grunt = Enemies.find('tojongdak') ?? Enemies.all().find((e) => e.tier === 'grunt');
      return grunt === undefined ? '—' : num(grunt.hp * actHpMul(act), 0);
    };
    const md = [
      `기준: 빈 밤손님 · 새총 3단계 · 단계 ${LEVEL} · 치명타 켬. 한 마리 ${num(b[0])}, 떼 여덟 ${num(b[1])}. 패 하나를 더했을 때 는 1초 피해(${SECONDS}초 평균). 큰 것부터.`,
      '',
      table(['패', '한 장: 한 마리', '%', '한 장: 떼', '%', '끝까지: 한 마리', '끝까지: 떼'], rows),
      '',
      '족보: "다 쥠"은 족보를 세우는 패를 다 쥔 것이 기준보다 더한 몫, "족보의 몫"은 거기서 그 패 한 장씩의 몫을 뺀 것.',
      '',
      table(['족보', '세우는 패', '다 쥠: 한 마리', '다 쥠: 떼', '족보의 몫: 한 마리', '족보의 몫: 떼'], setRows),
      '',
      ...(combo.length > 0
        ? [
            '부엉이 짝 맞춤(arsenal §8): 대장닭 과녁 하나, 단계 30, 사경, 치명타 켬. 대본은 참았다 쏘기 · 거리 520 까지 · 회피 뒤 쏘기를 섞어 가장 큰 한 방을 고른다. 사경 장닭(토종닭) 체력은 ' +
              `${leaderHp(4)}, 오경 ${leaderHp(5)} (대장이면 무리에 따라 더 크다).`,
            '',
            table(['구성', '가장 큰 한 방', '1초 피해'], combo.map((c) => [c.label, num(c.maxHit, 0), num(c.dps)])),
            '',
          ]
        : []),
      ...(sakRows.length > 0 ? ['삵의 회복(버릇 "피 맛"): 떼 여덟 코앞(거리 60)에서 딱총을 누를 때 1초에 낫는 체력과 한도.', '', table(['구성', '1초 회복', '한도'], sakRows), ''] : []),
      '- 설계서(cards §19)는 패 하나의 1초 피해 목표를 적지 않았다. 표시는 삵의 회복 한도에만 단다.',
    ].join('\n');
    return { md, flags };
  },
};
