/**
 * 1. 연장: 단계 1–5 와 각성의 1초 피해.
 *  - 한 마리: 과녁 하나. 대본의 밤손님이 자리(거리)와 쏘는 법을 바꿔 가며 가장 센 것을 고른다.
 *  - 떼: 느슨하게 모인 과녁 여덟의 합.
 *  - 빈 밤손님(버릇·재주·패 없음, 기본 스탯)이 들고, 치명타는 끈다(설계서의 "치명타 없이").
 *  - 장부(ledger)에서 연장의 출처와 그 연장이 건 화상·중독의 틱만 센다.
 * 설계서(arsenal §8)와 견주어 20% 넘게 어긋나면, 그리고 5단계 ÷ 1단계가 1.8–2.6 밖이면 표시한다.
 */
import { Weapons } from '@/sim/registry';
import { bestOf, moveName, styleName, type DummySetup, type FireStyle } from '../arena';
import type { Section, SectionCtx, SectionOut } from '../section';
import { flagRow, judge, num, table, type FlagRow } from '../table';
import { WEAPON_AWAKEN_MUL, WEAPON_PLAN, WEAPON_RATIO } from '../targets';

const SINGLE_RANGES = [60, 100, 150, 200, 260, 320, 400, 480];
const CROWD_RANGES = [100, 160, 240, 320, 400, 480];
/** 각성 ÷ 5단계가 이보다 작으면 과녁 앞에서 각성이 켜지지 않은 것으로 본다(쓰러뜨림 · 벽 · 회피에서 피는 각성) */
const AWAKEN_IDLE = 1.02;
/**
 * 재는 시간과 그 앞에 흘려보낼 시간. 느린 연장(활 한 바퀴 1.2초, 말뚝 1.25초)은 10초 창이면 한 발 차이로 ±12% 가 흔들리고,
 * 쌓이는 연장(장판 · 중독 · 쏠수록 느는 각성)은 처음 몇 초가 섞여 낮게 나온다. 30초 창이면 한 발 차이가 4% 안이다.
 */
const SECONDS = 30;
const WARMUP = 3;

/** 그 연장을 쏘는 법의 후보. 모으는 연장은 다 모아 놓기 하나, 나머지는 누름과 두 가지 끊어 쏘기 */
export function fireStyles(weaponId: string): FireStyle[] {
  const def = Weapons.get(weaponId);
  if (def.mode === 'charge') return [{ kind: 'charge' }];
  return [{ kind: 'hold' }, { kind: 'pulse', on: 2.5, off: 0.2 }, { kind: 'pulse', on: 1.2, off: 0.3 }];
}

/** 참았다 쏘는 버릇(부엉이)까지 보는 후보: 위의 것에 1.6초 쉬고 한 발 */
export function patientStyles(weaponId: string): FireStyle[] {
  const def = Weapons.get(weaponId);
  if (def.mode === 'charge') return [{ kind: 'charge' }, { kind: 'charge', rest: 1.6 }];
  return [...fireStyles(weaponId), { kind: 'pulse', on: 0.1, off: 1.6 }];
}

export interface WeaponCell {
  dps: number;
  range: number;
  style: string;
  move: string;
}

export interface WeaponRow {
  id: string;
  name: string;
  /** [1, 2, 3, 4, 5, 각성] (각성이 없으면 null) */
  single: Array<WeaponCell | null>;
  crowd: Array<WeaponCell | null>;
}

function sweep(weaponId: string, level: number, awakened: boolean, targets: number, ranges: number[]): WeaponCell {
  const setups: DummySetup[] = [];
  for (const fire of fireStyles(weaponId)) {
    for (const range of ranges) {
      setups.push({ weapon: { id: weaponId, level, awakened }, targets, range, fire, seconds: SECONDS, warmup: WARMUP, noCrit: true, seed: 11 });
    }
  }
  const { setup, result } = bestOf(setups);
  return { dps: result.dps, range: setup.range, style: styleName(setup.fire), move: moveName(setup.move) };
}

/** 일꾼의 일: 연장 하나를 다 잰다 */
export function weaponJob(args: { id: string }): WeaponRow {
  const def = Weapons.get(args.id);
  const single: Array<WeaponCell | null> = [];
  const crowd: Array<WeaponCell | null> = [];
  for (let lv = 1; lv <= 6; lv++) {
    const awakened = lv === 6;
    if (awakened && def.awaken === undefined) {
      single.push(null);
      crowd.push(null);
      continue;
    }
    const level = Math.min(lv, 5);
    single.push(sweep(args.id, level, awakened, 1, SINGLE_RANGES));
    crowd.push(sweep(args.id, level, awakened, 8, CROWD_RANGES));
  }
  return { id: args.id, name: def.name.ko, single, crowd };
}

export async function measureWeapons(ctx: SectionCtx, ids: string[]): Promise<WeaponRow[]> {
  return ctx.pool.map<WeaponRow>(
    'weapon',
    ids.map((id) => ({ id })),
    (_i, r) => ctx.log(`연장 ${r.name} 다 쟀다`),
  );
}

export function weaponTables(rows: WeaponRow[]): SectionOut {
  const flags: FlagRow[] = [];
  const cell = (c: WeaponCell | null): string => (c === null ? '—' : num(c.dps));
  const ratio = (r: WeaponRow): number | null => {
    const a = r.single[0];
    const b = r.single[4];
    return a !== null && b !== null && a.dps > 0 ? b.dps / a.dps : null;
  };

  const single = table(
    ['연장', '1', '2', '3', '4', '5', '각성', '5÷1', '5단계 자리 · 쏘기'],
    rows.map((r) => {
      const c5 = r.single[4];
      return [r.name, ...r.single.map(cell), num(ratio(r), 2), c5 === null ? '—' : `${c5.range} · ${c5.style}`];
    }),
  );
  const crowd = table(
    ['연장', '1', '2', '3', '4', '5', '각성', '5단계 ÷ 한 마리', '5단계 자리 · 쏘기'],
    rows.map((r) => {
      const c5 = r.crowd[4];
      const s5 = r.single[4];
      return [r.name, ...r.crowd.map(cell), s5 !== null && c5 !== null && s5.dps > 0 ? num(c5.dps / s5.dps, 1) : '—', c5 === null ? '—' : `${c5.range} · ${c5.style}`];
    }),
  );

  const versus: string[][] = [];
  for (const r of rows) {
    const plan = WEAPON_PLAN[r.id];
    const lv1 = r.single[0]?.dps ?? null;
    const lv5 = r.single[4]?.dps ?? null;
    const awk = r.single[5]?.dps ?? null;
    // 5단계에만 붙는 덤(bonus5)은 5÷1 에서 덜어 낸다
    const rawRt = ratio(r);
    const rt = rawRt === null ? null : rawRt / (plan?.bonus5 ?? 1);
    const j1 = judge(lv1, plan?.lv1);
    const j5 = judge(lv5, plan?.lv5);
    const rTarget = plan?.ratio ?? WEAPON_RATIO;
    const jr = judge(rt, rTarget);
    const aw = awk !== null && lv5 !== null && lv5 > 0 ? awk / lv5 : null;
    const idle = aw !== null && aw < AWAKEN_IDLE;
    const ja = judge(idle ? null : aw, aw === null ? null : { value: WEAPON_AWAKEN_MUL });
    // 설계서가 다른 자리를 두고 셈한 연장: 값과 차이는 적되 표시는 달지 않는다
    const apart = plan?.cond !== undefined;
    const f = (flag: string): string => (apart ? '조건 다름' : flag);
    versus.push([r.name, num(lv1), j1.plan, j1.diff, f(j1.flag), num(lv5), j5.plan, j5.diff, f(j5.flag), num(rt, 2), jr.plan, f(jr.flag), num(aw, 2), idle ? '켜지지 않음' : ja.flag, plan?.cond ?? plan?.note ?? '']);
    if (!apart) {
      flags.push(flagRow('연장', `${r.name} 1단계`, lv1, plan?.lv1));
      flags.push(flagRow('연장', `${r.name} 5단계`, lv5, plan?.lv5));
      const fr = flagRow('연장', `${r.name} 5÷1`, rt, rTarget);
      fr.measured = num(rt, 2);
      flags.push(fr);
    }
    if (aw !== null && !idle) {
      const fa = flagRow('연장', `${r.name} 각성÷5`, aw, { value: WEAPON_AWAKEN_MUL });
      fa.measured = num(aw, 2);
      flags.push(fa);
    }
  }
  const vs = table(
    ['연장', '1단계', '설계', '차이', '표시', '5단계', '설계', '차이', '표시', '5÷1', '범위', '표시', '각성÷5', '표시(1.7)', '덧말'],
    versus,
  );
  const md = [
    `한 마리의 1초 피해(치명타 없이, ${WARMUP}초 뒤부터 ${SECONDS}초 평균). 대본의 밤손님이 거리와 쏘는 법을 바꿔 보고 가장 센 것을 적었다. 각성은 5단계에 각성을 더한 값이다.`,
    '',
    single,
    '',
    '떼(과녁 여덟, 둘레 55)에 들어간 1초 피해의 합.',
    '',
    crowd,
    '',
    '설계서(arsenal §8)와 견줌. 허용 ±20%, 5÷1 은 1.8–2.6(떡메 · 말뚝은 설계서의 범위). 각성은 5단계의 1.7배를 겨눴다.',
    '',
    vs,
    '',
    '- 과녁은 쓰러지지 않고 움직이지 않는다. 쓰러뜨림 · 벽 · 회피에서 피는 각성은 켜지지 않아 "켜지지 않음"으로 적었다(표시하지 않는다).',
    '- 장판을 까는 연장(먹물통 · 등잔 · 담뱃대 · 호리병)은 과녁이 장판을 떠나지 않아 장판이 겹친 값이다. 서 있는 우두머리에게 가까운 값이다.',
    '  먹물통 · 등잔 · 담뱃대는 설계서가 장판에 반쯤 걸친 닭으로 셈했다. 견줄 수 없어 "조건 다름"으로 적고 머리 표에 올리지 않는다.',
    '- 과녁은 반지름 14(싸움닭 · 울음닭 남짓)다. 나란히 나가는 탄이 많으면(솔잎 각성의 다섯 줄, 사이 9) 바깥 것이 빗나간다. 반지름 16 이 넘는 큰 닭 · 우두머리에게는 다 맞아 이보다 높다.',
    '- 말뚝은 벽이 먼 싸움터라 박히는 덧피해가 거의 없다(설계 범위의 아래쪽).',
  ].join('\n');
  return { md, flags };
}

export const weaponsSection: Section = {
  id: 'weapons',
  title: '1. 연장',
  async run(ctx) {
    const ids = Weapons.ids().filter((id) => !id.startsWith('balance.') && (ctx.only === undefined || ctx.only.includes(id)));
    return weaponTables(await measureWeapons(ctx, ids));
  },
};
