/**
 * 2. 재주: 1단계 · 5단계 · 비기의 1초 피해. 과녁 셋(어깨를 붙인 셋)과 한 마리.
 *  - 재주는 재사용이 돌면 알아서 나간다. 대본의 밤손님은 쏘지 않고 과녁 쪽을 겨눈 채 서 있거나(거리 여럿),
 *    과녁 둘레를 돌거나(반지름 여럿, 회피를 섞거나 말거나), 과녁을 꿰뚫고 오간다. 가장 센 것을 고른다.
 *    달리는 재주(연날리기 · 굴렁쇠 · 썰매타기 · 그네뛰기)는 돌거나 오갈 때 값이 난다.
 *  - 빈 밤손님이 들고, 치명타는 끈다. 장부에서 연장이 아닌 밤손님 쪽 출처를 다 센다(재주와 그 재주가 부른 아군, 화상·중독의 틱).
 *  - 피해 말고 주는 것: 같은 싸움에서 과녁이 기절·빙결로 묶인 몫, 둔화·서리의 평균 세기, 저주가 걸린 몫.
 *    그리고 지키기 싸움(arena.guardFight)에서 재주가 덜어 준 받은 피해의 몫.
 * 설계서(skills §16)와 견준다: 1단계 닭 셋 · 한 마리, 5단계는 그 세 배, 비기는 일곱 할 더.
 */
import { Skills } from '@/sim/registry';
import { bestOf, guardFight, moveName, type DummyResult, type DummySetup, type MoveStyle } from '../arena';
import type { Section, SectionCtx, SectionOut } from '../section';
import { flagRow, judge, num, share, table, type FlagRow } from '../table';
import { SKILL_AWAKEN_MUL, SKILL_LV5_MUL, SKILL_PLAN } from '../targets';

const SECONDS = 30;

const STILL = [40, 80, 130, 200, 300];
const MOVES: Array<{ move: MoveStyle; dash: boolean }> = [
  { move: { kind: 'orbit', r: 70 }, dash: false },
  { move: { kind: 'orbit', r: 130 }, dash: false },
  { move: { kind: 'orbit', r: 200 }, dash: false },
  { move: { kind: 'orbit', r: 70 }, dash: true },
  { move: { kind: 'orbit', r: 130 }, dash: true },
  { move: { kind: 'shuttle', len: 420 }, dash: false },
  { move: { kind: 'shuttle', len: 420 }, dash: true },
];

export interface SkillCell {
  dps: number;
  /** 처음 6초 */
  early: number;
  how: string;
  control: DummyResult['control'];
}

export interface SkillRow {
  id: string;
  name: string;
  cooldown: number;
  /** [1단계, 5단계, 비기] × [셋, 한 마리] */
  three: Array<SkillCell | null>;
  one: Array<SkillCell | null>;
  /** 지키기: 재주 없이 받은 1초 피해, 1단계 · 5단계로 받은 1초 피해 */
  guard: { base: number; lv1: number; lv5: number };
}

function sweep(id: string, level: number, awakened: boolean, targets: number): SkillCell {
  const setups: DummySetup[] = [];
  for (const range of STILL) {
    setups.push({ skills: [{ id, level, awakened }], targets, range, fire: { kind: 'none' }, seconds: SECONDS, noCrit: true, seed: 13 });
  }
  for (const m of MOVES) {
    setups.push({ skills: [{ id, level, awakened }], targets, range: 160, fire: { kind: 'none' }, move: m.move, dash: m.dash, seconds: SECONDS, noCrit: true, seed: 13 });
  }
  const { setup, result } = bestOf(setups);
  const how = (setup.move ?? { kind: 'still' }).kind === 'still' ? `제자리 ${setup.range}` : `${moveName(setup.move)}${setup.dash === true ? ' + 회피' : ''}`;
  return { dps: result.dps, early: result.early, how, control: result.control };
}

/** 지키기 싸움은 셋만 따로 돌리면 되므로 같이 묶는다 */
let guardBase: number | null = null;

export function skillJob(args: { id: string }): SkillRow {
  const def = Skills.get(args.id);
  const three: Array<SkillCell | null> = [];
  const one: Array<SkillCell | null> = [];
  for (const [level, awakened] of [
    [1, false],
    [5, false],
    [5, true],
  ] as Array<[number, boolean]>) {
    if (awakened && def.awaken === undefined) {
      three.push(null);
      one.push(null);
      continue;
    }
    three.push(sweep(args.id, level, awakened, 3));
    one.push(sweep(args.id, level, awakened, 1));
  }
  if (guardBase === null) guardBase = guardFight({ seconds: SECONDS }).taken;
  const lv1 = guardFight({ seconds: SECONDS, skills: [{ id: args.id, level: 1 }] }).taken;
  const lv5 = guardFight({ seconds: SECONDS, skills: [{ id: args.id, level: 5 }] }).taken;
  return { id: args.id, name: def.name.ko, cooldown: def.cooldown, three, one, guard: { base: guardBase, lv1, lv5 } };
}

export async function measureSkills(ctx: SectionCtx, ids: string[]): Promise<SkillRow[]> {
  return ctx.pool.map<SkillRow>(
    'skill',
    ids.map((id) => ({ id })),
    (_i, r) => ctx.log(`재주 ${r.name} 다 쟀다`),
  );
}

function controlText(c: DummyResult['control'] | undefined): string {
  if (c === undefined) return '—';
  const parts: string[] = [];
  if (c.locked >= 0.005) parts.push(`묶음 ${share(c.locked)}`);
  if (c.slow >= 0.005) parts.push(`둔화 ${share(c.slow)}`);
  if (c.curse >= 0.005) parts.push(`저주 ${share(c.curse)}`);
  return parts.length > 0 ? parts.join(' · ') : '—';
}

export function skillTables(rows: SkillRow[]): SectionOut {
  const flags: FlagRow[] = [];
  const out: string[][] = [];
  const vs: string[][] = [];
  const other: string[][] = [];
  for (const r of rows) {
    const plan = SKILL_PLAN[r.id];
    const t1 = r.three[0]?.dps ?? null;
    const t5 = r.three[1]?.dps ?? null;
    const ta = r.three[2]?.dps ?? null;
    const o1 = r.one[0]?.dps ?? null;
    const o5 = r.one[1]?.dps ?? null;
    out.push([r.name, num(r.cooldown), num(t1), num(r.three[0]?.early ?? null), num(o1), num(t5), num(o5), num(ta), num(r.one[2]?.dps ?? null), r.three[0]?.how ?? '—', r.three[1]?.how ?? '—']);
    const tg3 = plan ? { value: plan.three } : null;
    const tg1 = plan ? { value: plan.one } : null;
    const tg5 = plan ? { value: plan.three * SKILL_LV5_MUL } : null;
    const tga = plan && ta !== null ? { value: plan.three * SKILL_LV5_MUL * SKILL_AWAKEN_MUL } : null;
    const j3 = judge(t1, tg3);
    const j1 = judge(o1, tg1);
    const j5 = judge(t5, tg5);
    const ja = judge(ta, tga);
    vs.push([r.name, num(t1), j3.plan, j3.flag, num(o1), j1.plan, j1.flag, num(t5), j5.plan, j5.flag, num(ta), ja.plan, ja.flag]);
    flags.push(flagRow('재주', `${r.name} 1단계 셋`, t1, tg3));
    flags.push(flagRow('재주', `${r.name} 1단계 한 마리`, o1, tg1));
    flags.push(flagRow('재주', `${r.name} 5단계 셋`, t5, tg5));
    if (ta !== null) flags.push(flagRow('재주', `${r.name} 비기 셋`, ta, tga));
    const g = r.guard;
    const cut = (v: number): string => (g.base > 0 ? `${Math.round((1 - v / g.base) * 100)}%` : '—');
    other.push([r.name, plan?.note ?? '—', controlText(r.three[0]?.control), controlText(r.three[1]?.control), cut(g.lv1), cut(g.lv5)]);
  }
  const md = [
    `과녁 셋과 한 마리에 들어간 1초 피해(치명타 없이, 1.5초 뒤부터 ${SECONDS}초를 잰 평균). "처음 6초"는 싸움을 연 때부터 6초의 평균이다(독·장판이 쌓이기 전). "어떻게"는 가장 센 대본이다.`,
    '',
    table(['재주', '재사용', '1단계 셋', '처음 6초', '1단계 한 마리', '5단계 셋', '5단계 한 마리', '비기 셋', '비기 한 마리', '1단계 어떻게', '5단계 어떻게'], out),
    '',
    `설계서(skills §16)와 견줌: 1단계 셋 · 한 마리는 표의 값, 5단계는 그 ${SKILL_LV5_MUL}배, 비기는 다시 ${SKILL_AWAKEN_MUL}배. 허용 ±20%.`,
    '',
    table(['재주', '1단계 셋', '설계', '표시', '1단계 한 마리', '설계', '표시', '5단계 셋', '설계', '표시', '비기 셋', '설계', '표시'], vs),
    '',
    '피해 말고 주는 것. 묶음 = 과녁이 기절·빙결로 서 있던 몫, 둔화 = 둔화·서리의 평균 세기, 저주 = 저주가 걸린 몫(과녁 셋, 가장 센 대본에서).',
    '덜 받음 = 지키기 싸움(쏘는 닭 셋 + 달려드는 닭 둘, 밤손님은 제자리)에서 재주가 없을 때보다 덜 받은 피해의 몫.',
    '',
    table(['재주', '설계서가 적은 것', '1단계', '5단계', '덜 받음 1단계', '덜 받음 5단계'], other),
    '',
    `- 지키기 싸움에서 재주 없이 받은 피해: 1초에 ${num(rows[0]?.guard.base ?? null)}.`,
    '- 과녁은 쓰러지지 않으니 "체력 n% 아래면 넘긴다"(비석치기 · 고누의 끝내기)는 들지 않는다. 체력에 비례하는 피해(씨름)는 체력 100 인 닭에 맞춘 값이다.',
  ].join('\n');
  return { md, flags };
}

export const skillsSection: Section = {
  id: 'skills',
  title: '2. 재주',
  async run(ctx) {
    const ids = Skills.ids().filter((id) => !id.startsWith('balance.') && (ctx.only === undefined || ctx.only.includes(id)));
    return skillTables(await measureSkills(ctx, ids));
  },
};
