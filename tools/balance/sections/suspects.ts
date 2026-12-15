/**
 * 8. 짚이는 것: 손으로 놀아 본 사람이 "이상하다"고 적어 둔 것을 하나씩 잰다. 줄마다 참/거짓과 그 수.
 * 참 = 짚은 대로다(문제가 있다), 거짓 = 잰 값이 짚은 것과 다르다.
 */
import { giveCard, upgradeSkill } from '@/sim';
import { Bosses, Skills } from '@/sim/registry';
import { baseRunMods } from '@/sim';
import { combatSpec } from '@/sim/run';
import { makeTestWorld, spawnTestEnemy } from '@/sim/testkit';
import type { InputFrame } from '@/input/types';
import type { Enemy } from '@/sim/types';
import { DT } from '@/sim/types';
import { dummyFight, equip } from '../arena';
import { fairBuilds, fairSeeds, FAIR_PILOT, FAIR_HOURS, snapFor } from '../fair';
import type { FightOpts, FightOut } from '../play';
import { NEUTRAL_GUEST } from '../probe';
import type { Section, SectionCtx, SectionOut } from '../section';
import { num, share, table, type FlagRow } from '../table';
import { SKILL_LV5_MUL, SKILL_AWAKEN_MUL, SKILL_PLAN } from '../targets';
import { setCards } from './cards';
import type { SkillRow } from './skills';

const idle = (): InputFrame => ({ mx: 0, my: 0, aim: 0, aimDist: 200, fire: false, dash: false, skill: false, interact: false });

/** 굴렁쇠: 돌며 쏘기(둘레 220) · 꿰뚫고 오가기(420)에서 1초에 맞힌 수와 1초 피해 */
export function hoopJob(a: { style: 'kite' | 'charge' }): { hits: number; dps: number } {
  const r = dummyFight({
    skills: [{ id: 'gulleongsoe', level: 1 }],
    targets: 3,
    range: 160,
    fire: { kind: 'none' },
    move: a.style === 'kite' ? { kind: 'orbit', r: 220 } : { kind: 'shuttle', len: 420 },
    seconds: 30,
    noCrit: true,
    seed: 31,
  });
  let hits = 0;
  for (const [k, v] of r.ledger.hits) if (k.includes('gulleongsoe')) hits += v;
  return { hits: hits / 30, dps: r.dps };
}

/** 강강술래: 단계를 올린 뒤 춤꾼의 체력 */
export function dancerJob(): Array<{ level: number; count: number; hp: number[] }> {
  const { world, player } = makeTestWorld({ seed: 37, charId: NEUTRAL_GUEST, spec: { act: 1, budget: 0 } });
  equip(player, { skills: [{ id: 'ganggangsullae', level: 1 }] });
  const out: Array<{ level: number; count: number; hp: number[] }> = [];
  const frames = [idle()];
  for (let lv = 1; lv <= 5; lv++) {
    if (lv > 1) upgradeSkill(player, 'ganggangsullae');
    for (let i = 0; i < Math.round(3 / DT); i++) {
      world.step(frames);
      world.fx.length = 0;
    }
    const dancers = world.allies.filter((x) => x.defId === 'chumkkun' && !x.dead);
    out.push({ level: lv, count: dancers.length, hp: dancers.map((d) => d.hp) });
  }
  return out;
}

/** 받아 우는 소리(뒷소리)의 원: 거리 d 에서 react 초 뒤에 똑바로 달아나면 맞는가 */
export function echoJob(a: { d: number; react: number; speed: number }): { hit: boolean; speed: number } {
  const { world, player } = makeTestWorld({ seed: 41, charId: NEUTRAL_GUEST, spec: { act: 1, budget: 0 } });
  const base = player.stats.get('moveSpeed');
  player.stats.setMods('meta', [
    { stat: 'maxHp', add: 10000 },
    { stat: 'moveSpeed', add: a.speed - base },
  ]);
  player.hp = player.maxHp;
  // 막 선 밤손님은 잠깐 맞지 않는다(iframes). 그 틈을 지운다
  (player as unknown as { iframes: number }).iframes = 0;
  const e = spawnTestEnemy(world, 'dwitsori', a.d, 0);
  e.data.dw_lay = world.time;
  const before = player.damageTaken;
  const f = idle();
  const frames = [f];
  for (let i = 0; i < Math.round(1.2 / DT); i++) {
    f.mx = world.time >= a.react ? -1 : 0;
    world.step(frames);
    world.fx.length = 0;
  }
  return { hit: player.damageTaken > before, speed: player.stats.get('moveSpeed') };
}

/**
 * 고도리 하나만 쥔 밤손님 둘레 300 에 울음닭 넷. 쏘지 않는다. 울음닭이 쓰러지는 때와, 한 번에 쓰러졌는가.
 * 싸움은 그 경의 울음 끊기 길목(길목 3) 주문서 그대로다(목표만 섬멸로 두어 울음닭이 저절로 서지 않게): 닭 체력(우는 닭 상한 CROWER_HP 포함)과 패의 lv 배율이 판과 같다.
 */
export function godoriJob(a: { act: number }): { deaths: number[]; outright: number; crowingAtDeath: number; n: number } {
  const spec = combatSpec({ seed: 'balance-godori', serial: 0, biomeId: 'chogyeong', act: a.act, nodeIndex: 3, nodeId: 10, kind: 'fight', objective: 'silence', mods: baseRunMods(), players: 1, depth: 0 });
  const { world, player } = makeTestWorld({ seed: 43, charId: NEUTRAL_GUEST, spec: { ...spec, seed: 43, budget: 0, objective: 'purge' } });
  for (const c of setCards('godori')) giveCard(player, c);
  player.stats.setMods('meta', [{ stat: 'maxHp', add: 10000 }]);
  world.levelUp(10);
  player.hp = player.maxHp;
  const foes: Enemy[] = [];
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2;
    foes.push(spawnTestEnemy(world, 'ureumdak', Math.cos(ang) * 300, Math.sin(ang) * 300));
  }
  const hitsTaken = new Map<number, number>();
  const lastHp = new Map<number, number>(foes.map((e) => [e.id, e.hp]));
  const deaths: number[] = [];
  let outright = 0;
  let crowingAtDeath = 0;
  const frames = [idle()];
  for (let i = 0; i < Math.round(30 / DT) && deaths.length < foes.length; i++) {
    const crowing = new Map(foes.map((e) => [e.id, e.crow > 0]));
    world.step(frames);
    world.fx.length = 0;
    player.hp = player.maxHp;
    for (const e of foes) {
      const was = lastHp.get(e.id) ?? 0;
      if (was <= 0) continue;
      const now = e.dead ? 0 : e.hp;
      if (now < was) hitsTaken.set(e.id, (hitsTaken.get(e.id) ?? 0) + 1);
      lastHp.set(e.id, now);
      if (now <= 0) {
        deaths.push(world.time);
        if ((hitsTaken.get(e.id) ?? 0) === 1) outright++;
        if (crowing.get(e.id) === true) crowingAtDeath++;
      }
    }
  }
  return { deaths, outright, crowingAtDeath, n: foes.length };
}

const mean = (xs: number[]): number => (xs.length === 0 ? NaN : xs.reduce((s, x) => s + x, 0) / xs.length);
const tf = (b: boolean | null): string => (b === null ? '—' : b ? '참' : '거짓');

export const suspectsSection: Section = {
  id: 'suspects',
  title: '8. 짚이는 것',
  async run(ctx: SectionCtx): Promise<SectionOut> {
    const builds = await fairBuilds(ctx);
    const seeds = fairSeeds(ctx.quick);
    const pool = ctx.pool;
    /** 싸움 하나를 씨앗마다. built 가 있으면 그 경 · 그 때의 공정한 구성을 든다 */
    const fight = (o: Omit<FightOpts, 'seed' | 'build'>, built: { act: number; at: 'start' | 'boss' } | null): Promise<FightOut[]> =>
      pool.map<FightOut>(
        'fight',
        Array.from({ length: seeds }, (_, s) => ({ ...o, seed: `balance-suspect-${s + 1}`, build: built === null ? null : snapFor(builds, s, built.act, built.at) })),
      );
    const echoDs = [30, 50, 70, 90, 110];
    const [hoop, dancers, skills, echo, godori, alhalmeom, alAim, heavy, silence, silenceG] = await Promise.all([
      pool.map<{ hits: number; dps: number }>('hoop', [{ style: 'kite' }, { style: 'charge' }]),
      pool.map<Array<{ level: number; count: number; hp: number[] }>>('dancers', [{}]),
      pool.map<SkillRow>('skill', ['ganggangsullae', 'sumbakkokjil', 'chajeon'].filter((id) => Skills.has(id)).map((id) => ({ id }))),
      pool.map<{ hit: boolean; speed: number }>(
        'echo',
        echoDs.flatMap((d) => [0, 0.15].map((react) => ({ d, react, speed: 200 }))),
      ),
      pool.map<{ deaths: number[]; outright: number; crowingAtDeath: number; n: number }>('godori', [1, 3, 5].map((act) => ({ act }))),
      fight({ act: 1, kind: { boss: 'alhalmeom' }, hours: null, pilot: FAIR_PILOT, mode: 'bot', maxSeconds: 360 }, null),
      fight({ act: 1, kind: { boss: 'alhalmeom' }, hours: null, pilot: 1, mode: 'aim', maxSeconds: 360 }, null),
      Promise.all(
        ['huindak', 'gyeryong'].filter((id) => Bosses.has(id)).map((id) =>
          fight({ act: Bosses.get(id).act, kind: { boss: id }, hours: FAIR_HOURS, pilot: FAIR_PILOT, mode: 'bot', maxSeconds: 360 }, { act: 3, at: 'boss' }),
        ),
      ),
      fight({ act: 2, kind: { silence: true }, hours: FAIR_HOURS, pilot: FAIR_PILOT, mode: 'bot', maxSeconds: 240 }, { act: 2, at: 'start' }),
      fight({ act: 2, kind: { silence: true }, hours: FAIR_HOURS, pilot: FAIR_PILOT, mode: 'bot', maxSeconds: 240, extraCards: setCards('godori') }, { act: 2, at: 'start' }),
    ]);
    const rows: string[][] = [];
    const skill = (id: string): SkillRow | undefined => skills.find((s) => s.id === id);
    // 1. 굴렁쇠
    {
      const [kite, charge] = hoop;
      const plan = SKILL_PLAN.gulleongsoe?.three ?? null;
      rows.push(['굴렁쇠: 돌며 쏘면 거의 안 맞는다', tf(kite.hits < 0.2), `둘레 220 돌기: 1초 ${num(kite.hits, 2)}번 · 1초 피해 ${num(kite.dps)}`]);
      rows.push(['굴렁쇠: 달려들면 1초에 0.7번쯤 맞는다', tf(charge.hits >= 0.5 && charge.hits <= 0.9), `과녁을 꿰뚫고 오가기: 1초 ${num(charge.hits, 2)}번 · 1초 피해 ${num(charge.dps)} (설계 셋 ${num(plan)})`]);
    }
    // 2. 강강술래
    {
      const g = skill('ganggangsullae');
      const d = dancers[0];
      const expect = (lv: number): number => (lv >= 5 ? 48 : lv >= 3 ? 36 : 24);
      const stale = d.filter((x) => x.hp.some((h) => h < expect(x.level) - 0.01));
      const t1 = g?.three[0]?.dps ?? null;
      rows.push(['강강술래 1단계 1초 피해가 2.5쯤', tf(t1 !== null && t1 < 4), `셋 ${num(t1)} · 한 마리 ${num(g?.one[0]?.dps ?? null)} (설계 ${num(SKILL_PLAN.ganggangsullae?.three ?? null)})`]);
      rows.push(['강강술래: 단계를 올려도 춤꾼이 옛 체력 그대로', tf(stale.length > 0), d.map((x) => `${x.level}단계 ${x.count}명 체력 ${x.hp.map((h) => num(h, 0)).join('/')}(새로 서면 ${expect(x.level)})`).join(' · ')]);
    }
    // 3. 숨바꼭질
    {
      const s = skill('sumbakkokjil');
      const v = s?.three[0]?.dps ?? null;
      rows.push(['숨바꼭질 1초 피해가 2–4', tf(v !== null && v >= 2 && v <= 4), `셋 ${num(v)} · 한 마리 ${num(s?.one[0]?.dps ?? null)} (설계 셋 ${num(SKILL_PLAN.sumbakkokjil?.three ?? null)})`]);
    }
    // 4. 차전놀이 비기
    {
      const s = skill('chajeon');
      const v = s?.three[2]?.dps ?? null;
      const v5 = s?.three[1]?.dps ?? null;
      const plan = SKILL_PLAN.chajeon !== undefined ? SKILL_PLAN.chajeon.three * SKILL_LV5_MUL * SKILL_AWAKEN_MUL : null;
      // 비기는 대장닭이 떨어질 때 켜진다. 과녁은 대장닭도 아니고 쓰러지지도 않으니, 5단계와 같게 나오면 잰 것이 아니다
      const off = v !== null && v5 !== null && v <= v5 * 1.02;
      const verdict = off ? '잴 수 없음' : tf(v !== null && v >= 30 && v <= 38);
      const why = off ? '비기가 켜지지 않았다(대장닭이 떨어져야 켜진다. 과녁은 대장닭이 아니고 쓰러지지 않는다)' : '과녁은 대장닭이 아니다';
      rows.push(['차전놀이 5단계 비기가 34쯤 (설계 30)', verdict, `비기 셋 ${num(v)} · 5단계 셋 ${num(v5)} (설계 비기 ${num(plan)}). ${why}`]);
    }
    // 5. 받아 우는 소리
    {
      const cells = echoDs.map((d, i) => {
        const now = echo[i * 2];
        const late = echo[i * 2 + 1];
        return `${d}: ${now.hit ? '맞음' : '피함'}/${late.hit ? '맞음' : '피함'}`;
      });
      // 사람의 손(0.15초 늦게)으로 뒷소리에 붙어 있던 거리(70 안쪽)에서 다 맞으면 참
      const hitNear = echoDs.every((d, i) => d > 70 || echo[i * 2 + 1].hit);
      rows.push([`뒷소리 받아 울기(둘레 170, 0.7초)는 걸음 ${num(echo[0]?.speed ?? null, 0)}로 거의 못 피한다`, tf(hitNear), `거리: 바로 달아남/0.15초 늦게 · ${cells.join(' · ')}`]);
    }
    // 6. 알할멈
    {
      const won = alhalmeom.filter((f) => f.won).length;
      const aimWon = alAim.filter((f) => f.won);
      rows.push(['단계 1 봇은 알할멈을 못 잡는다', tf(won === 0), `봇 ${won}/${alhalmeom.length} 이김 (쓰러짐 ${alhalmeom.filter((f) => f.died).length}) · 쓰러지지 않고 겨누면 ${aimWon.length > 0 ? `${num(mean(aimWon.map((f) => f.time)))}초` : '못 잡음'}`]);
    }
    // 7. 흰닭 · 계룡
    {
      const ids = ['huindak', 'gyeryong'].filter((id) => Bosses.has(id));
      const parts = ids.map((id, i) => `${Bosses.get(id).name.ko} ${heavy[i].filter((f) => f.won).length}/${heavy[i].length} 이김 · 잃은 체력 ${share(mean(heavy[i].map((f) => f.hpLost)))}`);
      const beaten = heavy.some((fs) => fs.filter((f) => f.won).length < fs.length / 2);
      rows.push(['흰닭 · 계룡은 덜 큰 구성(삼경 우두머리 앞 구성)의 봇을 이긴다', tf(beaten), parts.join(' · ')]);
    }
    // 8. 고도리
    {
      const per = godori.map((g, i) => `${[1, 3, 5][i]}경: ${g.deaths.length}/${g.n} 쓰러짐, 한 번에 ${g.outright}, 울다가 ${g.crowingAtDeath}, 마지막 ${g.deaths.length === g.n ? `${num(g.deaths[g.n - 1])}초` : '—'}`);
      const acts = godori.map((g, i) => (g.outright > 0 ? [1, 3, 5][i] : 0)).filter((x) => x > 0);
      const verdict = acts.length === godori.length ? '참' : acts.length === 0 ? '거짓' : `${acts.join(' · ')}경에서만 참`;
      rows.push(['고도리의 솔개가 우는 울음닭을 한 번에 채 간다', verdict, `과녁 아닌 진짜 울음닭 넷(그 경 울음 끊기 길목의 체력), 쏘지 않음, 단계 10: ${per.join(' · ')}`]);
      const t = (fs: FightOut[]): string => `${fs.filter((f) => f.won).length}/${fs.length} 끊음, ${num(mean(fs.filter((f) => f.won).map((f) => f.time)))}초`;
      const fastG = mean(silenceG.filter((f) => f.won).map((f) => f.time));
      rows.push(['울음 끊기 길목에서 고도리가 있으면 10초 안쪽에 끝난다', tf(Number.isFinite(fastG) && fastG <= 12), `이경 공정한 구성: 고도리 없이 ${t(silence)} · 고도리를 더해 ${t(silenceG)}`]);
    }
    // 서당 은 7 구역에 있다
    const flags: FlagRow[] = [];
    const md = [
      `씨앗 ${seeds}개. 공정한 구성은 fair.ts (봇 눈썰미 ${FAIR_PILOT}, ${FAIR_HOURS}시간의 굴). 참 = 짚은 대로다.`,
      '',
      table(['짚은 것', '참/거짓', '잰 값'], rows),
      '',
      '- 서당(단계 1 사경 훈장 사냥)은 7. 싸움 구역의 마지막 줄에 있다.',
      '- 받아 울기: 뒷소리 바로 옆에서 원이 깔린 순간부터 반대쪽으로 곧장 달린다(회피 없이). 원은 뒷소리를 가운데로 깔린다.',
    ].join('\n');
    return { md, flags };
  },
};

