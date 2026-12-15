/**
 * 3. 밤손님: 시작 구성(제 연장 1단계 + 시작 재주 1단계, 단계 1)의 1초 피해. 과녁 하나와 느슨한 떼 여덟.
 *  - 셋을 잰다: 버릇 · 고유 재주를 다 쓴 것, 고유 재주를 빼고 버릇만, 둘 다 뺀 것(probe.ts guestVariant).
 *    버릇이 더한 몫 = 버릇만 − 둘 다 뺀 것, 고유 재주가 더한 몫 = 다 쓴 것 − 버릇만.
 *  - 대본의 밤손님은 자리 · 쏘는 법 · 돌기 · 회피를 바꿔 가며 가장 센 것을 고른다(셋 저마다 따로). 고유 재주는 재사용이 돌 때마다 쓴다.
 *  - 치명타는 켠다(밤손님의 기본 치명 5%). 체력 · 걸음 · 회피의 차이는 여기서 보지 않는다.
 */
import { Characters, Skills, Weapons } from '@/sim/registry';
import { bestOf, moveName, styleName, type DummySetup, type MoveStyle } from '../arena';
import { guestVariant } from '../probe';
import type { Section, SectionCtx, SectionOut } from '../section';
import { num, pct, table, type FlagRow } from '../table';
import { WEAPON_PLAN } from '../targets';
import { patientStyles } from './weapons';

const SECONDS = 30;
const STILL = [60, 120, 200, 300];
const MOVES: MoveStyle[] = [
  { kind: 'orbit', r: 100 },
  { kind: 'orbit', r: 180 },
  { kind: 'shuttle', len: 420 },
];

export interface GuestCell {
  dps: number;
  how: string;
}

export interface GuestRow {
  id: string;
  name: string;
  weapon: string;
  skill: string;
  /** [다 씀, 버릇만, 둘 다 뺌] × [한 마리, 떼] */
  single: GuestCell[];
  crowd: GuestCell[];
}

/** 시작 재주는 밤손님을 세울 때(initBuild) 저절로 든다 */
function sweep(charId: string, weaponId: string, active: boolean, targets: number): GuestCell {
  const setups: DummySetup[] = [];
  const base = {
    charId,
    weapon: { id: weaponId, level: 1 },
    targets,
    active,
    seconds: SECONDS,
    seed: 17,
  };
  for (const dash of [false, true]) {
    for (const fire of patientStyles(weaponId)) for (const range of STILL) setups.push({ ...base, range, fire, dash });
    for (const move of MOVES) for (const fire of patientStyles(weaponId)) setups.push({ ...base, range: 200, fire, move, dash });
  }
  const { setup, result } = bestOf(setups);
  const where = (setup.move ?? { kind: 'still' }).kind === 'still' ? `제자리 ${setup.range}` : moveName(setup.move);
  return { dps: result.dps, how: `${where} · ${styleName(setup.fire)}${setup.dash === true ? ' · 회피' : ''}` };
}

export function guestJob(args: { id: string }): GuestRow {
  const def = Characters.get(args.id);
  const variants: Array<{ passive: boolean; active: boolean }> = [
    { passive: true, active: true },
    { passive: true, active: false },
    { passive: false, active: false },
  ];
  const single: GuestCell[] = [];
  const crowd: GuestCell[] = [];
  for (const v of variants) {
    const charId = guestVariant(args.id, { passive: v.passive, active: true });
    single.push(sweep(charId, def.weapon, v.active, 1));
    crowd.push(sweep(charId, def.weapon, v.active, 8));
  }
  return {
    id: args.id,
    name: def.name.ko,
    weapon: Weapons.get(def.weapon).name.ko,
    skill: def.startSkill !== undefined ? Skills.get(def.startSkill).name.ko : '—',
    single,
    crowd,
  };
}

export function guestTables(rows: GuestRow[]): SectionOut {
  const t: string[][] = [];
  const how: string[][] = [];
  for (const r of rows) {
    const weaponId = Characters.get(r.id).weapon;
    const plan = WEAPON_PLAN[weaponId]?.lv1.value;
    const [s, sp, s0] = r.single;
    const [c, cp, c0] = r.crowd;
    t.push([
      r.name,
      `${r.weapon} · ${r.skill}`,
      num(s.dps),
      num(sp.dps - s0.dps),
      num(s.dps - sp.dps),
      num(c.dps),
      num(cp.dps - c0.dps),
      num(c.dps - cp.dps),
      plan !== undefined ? `${num(plan)} (${pct(s0.dps, plan)})` : '—',
    ]);
    how.push([r.name, s.how, c.how]);
  }
  const flags: FlagRow[] = [];
  const md = [
    `시작 구성(단계 1)의 1초 피해, 치명타 켬. 1.5초 뒤부터 ${SECONDS}초 평균. "더한 몫"은 그것을 뺀 같은 밤손님과의 차이다.`,
    '마지막 칸은 둘 다 뺀 한 마리 값(연장 1단계 + 시작 재주)과 연장 1단계 설계 값(arsenal §8, 치명타 없이)의 차이다 — 재주와 치명타 몫이 들어 있다.',
    '',
    table(['밤손님', '시작 구성', '한 마리', '버릇이 더함', '고유 재주가 더함', '떼 여덟', '버릇이 더함', '고유 재주가 더함', '연장 1단계 설계'], t),
    '',
    '가장 센 대본 (다 쓴 것):',
    '',
    table(['밤손님', '한 마리', '떼'], how),
    '',
    '- 설계서는 버릇 · 고유 재주의 1초 피해를 적지 않았다. 표시는 달지 않는다.',
  ].join('\n');
  return { md, flags };
}

export const guestsSection: Section = {
  id: 'guests',
  title: '3. 밤손님',
  async run(ctx: SectionCtx): Promise<SectionOut> {
    const ids = Characters.ids().filter((id) => !id.startsWith('balance.') && (ctx.only === undefined || ctx.only.includes(id)));
    const rows = await ctx.pool.map<GuestRow>(
      'guest',
      ids.map((id) => ({ id })),
      (_i, r) => ctx.log(`밤손님 ${r.name} 다 쟀다`),
    );
    return guestTables(rows);
  },
};
