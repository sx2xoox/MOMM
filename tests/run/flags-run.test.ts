/**
 * 판 진행 층이 읽는 깃발: allSilence · doubleBoss · blindCards · quickNight · noShops · shortActs,
 * 그리고 깃발이 싸움 주문서(CombatSpec.mods)에 그대로 실려 싸움터(와 손님 기기)로 가는지.
 */
import './_defs';
import { describe, expect, it } from 'vitest';
import { FixedLoop } from '@/game/loop';
import { Cards, defineMutator } from '@/sim/registry';
import { MAP_COLS, pilotStep, QUICK_NIGHT_PACE, RUN_FLAGS, SHORT_MAP_COLS } from '@/sim/run';
import { NEXT_BOSS_WAIT } from '@/sim/director';
import { killAll } from '@/sim/testkit';
import { DT } from '@/sim/types';
import { config, playOut, Run, seek, toMap, tracedHooks, winFight } from './_defs';

const flagWhim = (flag: string): string => {
  const id = `r.flag.${flag}`;
  defineMutator({ id, kind: 'whim', bounty: 0, name: { ko: flag }, desc: { ko: '시험 깃발.' }, apply: (m) => void (m.flags[flag] = true) });
  return id;
};
const ALL_SILENCE = flagWhim('allSilence');
const DOUBLE_BOSS = flagWhim('doubleBoss');
const BLIND = flagWhim('blindCards');
const QUICK = flagWhim('quickNight');
const NO_SHOPS = flagWhim('noShops');
const SHORT = flagWhim('shortActs');

const quiet = { seenStory: (): boolean => true };

/** 경의 우두머리 싸움이 막 시작될 때까지 */
function toBossFight(run: Run): void {
  for (let guard = 0; guard < 5000; guard++) {
    if (run.phase === 'combat') {
      if (run.node?.kind === 'boss') return;
      winFight(run);
    } else if (!pilotStep(run)) throw new Error(`${run.phase} 에서 멈췄다`);
  }
  throw new Error('우두머리 싸움에 닿지 못했다');
}

describe('깃발 이름', () => {
  it('판 진행 층의 새 깃발이 RUN_FLAGS 에 있다', () => {
    for (const f of ['allSilence', 'doubleBoss', 'blindCards', 'quickNight', 'noShops', 'shortActs']) expect(RUN_FLAGS).toContain(f);
  });
});

describe('지도를 바꾸는 깃발', () => {
  it('울음 장(allSilence): 싸움 길목의 목표가 늘 울음 끊기', () => {
    for (let i = 0; i < 6; i++) {
      const run = Run.create(config({ seed: `silence/${i}`, whims: [ALL_SILENCE] }), quiet);
      const fights = run.map.nodes.filter((n) => n.kind === 'fight');
      expect(fights.length).toBeGreaterThan(0);
      for (const n of fights) expect(n.objective).toBe('silence');
      run.pickNode(run.choices()[0].id);
      expect(run.world.spec!.objective).toBe('silence');
    }
  });

  it('장 없는 밤(noShops): 장 길목이 모두 쉼터가 된다 (지도 모양은 그대로)', () => {
    let shops = 0;
    for (let i = 0; i < 12; i++) {
      const seed = `noshop/${i}`;
      const plain = Run.create(config({ seed }), quiet);
      const bare = Run.create(config({ seed, whims: [NO_SHOPS] }), quiet);
      expect(bare.map.nodes.length).toBe(plain.map.nodes.length);
      for (const n of plain.map.nodes) {
        const m = bare.map.nodes[n.id]!;
        expect(m.next).toEqual(n.next);
        if (n.kind === 'shop') {
          shops++;
          expect(m.kind).toBe('rest');
        } else expect(m.kind).toBe(n.kind);
      }
      expect(bare.map.nodes.some((n) => n.kind === 'shop')).toBe(false);
    }
    expect(shops).toBeGreaterThan(0);
  });

  it('짧은 경(shortActs): 우두머리 앞 열이 넷이고, 판 하나가 그만큼 짧다', () => {
    const run = Run.create(config({ seed: 'short', whims: [SHORT] }), quiet);
    const boss = run.map.nodes.find((n) => n.kind === 'boss')!;
    expect(SHORT_MAP_COLS).toBe(4);
    expect(boss.col).toBe(SHORT_MAP_COLS);
    expect(Math.max(...run.map.nodes.filter((n) => n.kind !== 'boss').map((n) => n.col))).toBe(SHORT_MAP_COLS - 1);
    // 마지막 열은 쉼터나 장
    for (const n of run.map.nodes.filter((x) => x.col === SHORT_MAP_COLS - 1)) expect(['rest', 'shop']).toContain(n.kind);
    playOut(run);
    expect(run.result!.won).toBe(true);
    // 경마다 넷 + 우두머리, 오경은 끝 우두머리가 하나 더
    expect(run.depth).toBe(5 * (SHORT_MAP_COLS + 1) + 1);
    expect(run.depth).toBeLessThan(5 * (MAP_COLS + 1));
  });
});

describe('우두머리 둘 (doubleBoss)', () => {
  it('경의 두 우두머리가 한 싸움터에서 잇달아 서고, 보상은 끝에 한 번', () => {
    const { hooks, trace } = tracedHooks(() => true);
    const run = Run.create(config({ seed: 'double', depth: 1, whims: [DOUBLE_BOSS] }), hooks);
    const node = run.map.nodes.find((n) => n.kind === 'boss')!;
    // 초경의 우두머리 둘(r.boss1 · r.boss1b)이 지도를 지을 때 정해진다
    expect(node.bossNext).toBeDefined();
    expect([node.bossId, node.bossNext].sort()).toEqual(['r.boss1', 'r.boss1b']);
    toBossFight(run);
    expect(run.world.spec!.bossNext).toBe(node.bossNext);
    winFight(run);
    // 둘 다 쓰러뜨려야 넘어간다
    expect(run.bossKills).toEqual([node.bossId, node.bossNext]);
    expect(trace.bosses).toEqual([node.bossId, node.bossNext]);
    expect(run.counter(`boss:${node.bossId}`)).toBe(1);
    expect(run.counter(`boss:${node.bossNext}`)).toBe(1);
    expect(run.counter('bossKills')).toBe(2);
    // 보상 고르기는 한 번, 황금알은 우두머리마다 (meta.md 2장: 깃털과 황금알은 우두머리마다 센다)
    const offer = run.offer!;
    expect(offer.kind).toBe('reward');
    if (offer.kind !== 'reward') return;
    expect(offer.from).toBe('boss');
    expect(offer.eggs).toBe(2);
    run.skipOffer();
    toMap(run);
    expect(run.act).toBe(2);
  });

  it('그 경에 우두머리가 하나뿐이면 둘째 없이 평소처럼', () => {
    const run = Run.create(config({ seed: 'double/one', whims: [DOUBLE_BOSS] }), quiet);
    while (run.act < 2 && run.phase !== 'ended') {
      if (run.phase === 'combat') winFight(run);
      else pilotStep(run);
    }
    const node = run.map.nodes.find((n) => n.kind === 'boss')!;
    expect(node.bossNext).toBeUndefined();
  });

  it('첫째가 쓰러져도 싸움은 끝나지 않고, 숨 한 번 뒤 둘째가 같은 싸움터에 선다', () => {
    const run = Run.create(config({ seed: 'double/same', depth: 1, whims: [DOUBLE_BOSS] }), quiet);
    const node = run.map.nodes.find((n) => n.kind === 'boss')!;
    toBossFight(run);
    const w = run.world;
    const first = w.combat.bossId;
    // 목표 꼬리표는 우두머리 둘을 센다: 첫째가 쓰러진 사이에도 "1/1" 로 다 끝난 싸움처럼 보이지 않는다
    expect(w.combat.goal).toBe(2);
    expect(w.combat.count).toBe(0);
    let firstGoneAt = -1;
    for (let i = 0; i < 60 * 120 && w.combat.bossId === first; i++) {
      for (const p of w.players) (p as { iframes: number }).iframes = 1;
      if (i % 6 === 0) killAll(w, 0);
      run.step([null]);
      if (firstGoneAt < 0 && !w.enemyById.has(first)) firstGoneAt = w.time;
      if (firstGoneAt > 0 && w.combat.bossId === first) {
        expect(w.combat.count).toBe(1);
        expect(w.combat.progress).toBeCloseTo(0.5, 5);
      }
      expect(run.phase).toBe('combat');
      expect(w.combat.cleared).toBe(false);
    }
    expect(w.combat.bossId).not.toBe(first);
    expect(w.combat.goal).toBe(2);
    expect(w.combat.count).toBe(1);
    const second = w.enemyById.get(w.combat.bossId)!;
    expect(second.boss!.defId).toBe(node.bossNext);
    expect(second.hp).toBe(second.maxHp);
    expect(w.truce).toBe(false);
    expect(firstGoneAt).toBeGreaterThan(0);
    expect(w.time - firstGoneAt).toBeLessThanOrEqual(NEXT_BOSS_WAIT + 0.1);
    // 설계서(meta.md §2 dumeori): 첫째의 쓰러지는 연출이 끝나고 2초 뒤
    expect(NEXT_BOSS_WAIT).toBe(2);
    expect(w.time - firstGoneAt).toBeGreaterThanOrEqual(1.9);
  });
});

describe('엎어 둔 패 (blindCards)', () => {
  it('고르기 · 보상의 패가 한 급 올라 나오고 뒷면으로 깔린다. 장은 그대로', () => {
    let seenRanks = new Set<string>();
    for (let i = 0; i < 8; i++) {
      const run = Run.create(config({ seed: `blind/${i}`, whims: [BLIND] }), quiet);
      run.pickNode(run.choices()[0].id);
      winFight(run);
      while (run.phase === 'levelup') pilotStep(run);
      const offer = run.offer!;
      expect(offer.kind).toBe('reward');
      if (offer.kind !== 'reward') continue;
      expect(offer.blind).toBe(true);
      for (const o of offer.options) if (o.kind === 'card') seenRanks.add(Cards.get(o.id).rank);
    }
    // 피는 띠로 오르므로 나오지 않는다 (띠가 남아 있는 한)
    expect(seenRanks.has('pi')).toBe(false);
    expect(seenRanks.size).toBeGreaterThan(0);
    seenRanks = new Set();
    // 깃발 없이: 같은 씨앗에서 피가 나온다
    for (let i = 0; i < 8; i++) {
      const run = Run.create(config({ seed: `blind/${i}` }), quiet);
      run.pickNode(run.choices()[0].id);
      winFight(run);
      while (run.phase === 'levelup') pilotStep(run);
      const offer = run.offer!;
      if (offer.kind !== 'reward') continue;
      expect(offer.blind).toBeUndefined();
      for (const o of offer.options) if (o.kind === 'card') seenRanks.add(Cards.get(o.id).rank);
    }
    expect(seenRanks.has('pi')).toBe(true);
  });

  it('단계 올림도 엎어 두고 (다시 뽑아도 그대로), 장은 엎지 않는다', () => {
    const run = Run.create(config({ seed: 'blind/level', whims: [BLIND] }), quiet);
    run.pickNode(run.choices()[0].id);
    run.world.hooks.xp(run.xpNext);
    run.step([null]);
    const offer = run.offer!;
    expect(offer.kind).toBe('levelup');
    expect(offer.kind === 'levelup' && offer.blind).toBe(true);
    expect(run.reroll()).toBe(true);
    const again = run.offer!;
    expect(again.kind === 'levelup' && again.blind).toBe(true);
    const { run: shopRun, node } = seek('blind/shop', 'shop', { whims: [BLIND] });
    shopRun.pickNode(node.id);
    const shop = shopRun.offer!;
    expect(shop.kind).toBe('shop');
    expect((shop as { blind?: boolean }).blind).toBeUndefined();
  });
});

describe('깃발은 싸움 주문서에 실려 간다', () => {
  it('RunMods.flags 가 CombatSpec.mods 로 싸움터에 들고, JSON 으로 옮겨도 그대로다 (손님 기기도 같은 규칙)', () => {
    const run = Run.create(config({ seed: 'spec', whims: [QUICK, BLIND, ALL_SILENCE] }), quiet);
    run.pickNode(run.choices()[0].id);
    const spec = run.world.spec!;
    expect(spec.mods.flags.quickNight).toBe(true);
    expect(spec.mods.flags.blindCards).toBe(true);
    const copy = JSON.parse(JSON.stringify(spec)) as typeof spec;
    expect(copy.mods).toEqual(run.mods);
    expect(run.view().mods.flags.quickNight).toBe(true);
  });
});

describe('빠른 밤 (quickNight)', () => {
  it('게임 고리가 pace 만큼 빨리 민다: 1.5 면 화면 두 장에 세 틱', () => {
    expect(QUICK_NIGHT_PACE).toBe(1.5);
    let ticks = 0;
    let pace = 1;
    const loop = new FixedLoop({ tick: () => void ticks++, draw: () => {}, pace: () => pace, onError: (e) => { throw e; } }, null);
    for (let i = 0; i < 60; i++) loop.advance(DT);
    expect(ticks).toBe(60);
    ticks = 0;
    pace = QUICK_NIGHT_PACE;
    for (let i = 0; i < 60; i++) loop.advance(DT);
    expect(ticks).toBe(90);
    // 이상한 값은 1 로 친다
    ticks = 0;
    pace = Number.NaN;
    for (let i = 0; i < 10; i++) loop.advance(DT);
    expect(ticks).toBe(10);
  });
});
