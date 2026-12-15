/**
 * 우두머리 싸움의 시선(game/lean): 몸이 HUD 밑에 깔리지 않게 우두머리 쪽으로 기울이되 밤손님은 넉넉한 자리에 두고,
 * 마지막 한 방이 들어가면 쓰러지는 우두머리 쪽으로 옮겨 갔다가 몸이 걷히면 돌아온다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { DEATH_EASE_IN, EASE_BACK, KEEP_X_TELL, KEEP_Y_TELL, LeanDirector, PHASE_SHOW, bodyBox, bossTell, frameBoth, leanAxis } from '@/game/lean';
import type { LeanView, Spot } from '@/game/lean';
import type { SimEnemy } from '@/sim/internal';
import { beginBossDeath, spawnBoss } from '@/sim/boss';
import { enemyCtx, killAll, makeTestWorld, runTicks } from '@/sim/testkit';
import type { Enemy, Player, RunConfig } from '@/sim/types';
import type { World } from '@/sim/world';
import { makeRig } from '../net/rig';

const VIEW: LeanView = { viewW: 1280, viewH: 720, pads: [150, 100] };
const FRAME = 1 / 60;

function bossFight(): { world: World; player: Player; boss: Enemy } {
  const { world, player } = makeTestWorld({ seed: 7, players: 1, spec: { objective: 'boss', kind: 'boss', bossId: 'ogol', act: 4 } });
  const boss = world.getEnemy(world.combat.bossId)!;
  runTicks(world, 600, {}, () => boss.boss!.introT <= 0);
  return { world, player, boss };
}

/** 우두머리와 밤손님을 제자리에 세운다(보간 없이) */
function place(e: { x: number; y: number; px: number; py: number }, x: number, y: number): void {
  e.x = e.px = x;
  e.y = e.py = y;
}

function frames(lean: LeanDirector, world: World, n: number, calm = false): Spot | null {
  let s: Spot | null = null;
  for (let i = 0; i < n; i++) s = lean.update({ world, alpha: 1, dt: FRAME, view: VIEW, intro: false, calm });
  return s;
}

describe('한 축의 기울기(leanAxis)', () => {
  it('몸이 띠 안에 들면 가장 조금만 옮기고, 이미 들어 있으면 그대로 둔다', () => {
    // 화면 720, 위 150 · 아래 100 을 HUD 가 덮는다. 몸 [-500, -200] 이 띠 [n-210, n+260] 에 들려면 n ≤ -290
    expect(leanAxis(0, -500, -200, -50, 20, 720, 150, 100, 0, 0, true)).toBeCloseTo(-290);
    expect(leanAxis(-400, -500, -200, -450, -380, 720, 150, 100, 0, 0, true)).toBeCloseTo(-400);
  });

  it('밤손님이 넉넉한 자리 밖으로 밀리면 그만큼만 기운다', () => {
    // 밤손님 [-50, 20] 이 아래에서 200 안쪽에 남으려면 중심은 20 - 360 + 200 = -140 위로 못 간다
    expect(leanAxis(0, -900, -600, -50, 20, 720, 150, 100, 200, 200, true)).toBeCloseTo(-140);
  });

  it('몸이 띠보다 크면 위 축은 머리 끝을 띠 위끝에 붙인다', () => {
    expect(leanAxis(0, -1000, 0, -900, -850, 720, 150, 100, 0, 0, true)).toBeCloseTo(-1000 + 360 - 150);
    // 밤손님이 아래에 있으면 그쪽 넉넉한 자리까지만
    expect(leanAxis(0, -1000, 0, -50, 20, 720, 150, 100, 0, 0, true)).toBeCloseTo(20 - 360);
  });
});

describe('시선 감독(LeanDirector)', () => {
  it('우두머리 싸움이 아니면 null 을 돌려준다', () => {
    const { world } = makeTestWorld();
    expect(new LeanDirector().update({ world, alpha: 1, dt: FRAME, view: VIEW, intro: false, calm: false })).toBeNull();
  });

  it('우두머리가 위에 멀리 있으면 위로 기울되, 밤손님은 아래 HUD 띠 안쪽 12% 밖으로 밀려나지 않는다', () => {
    const { world, player, boss } = bossFight();
    place(boss as SimEnemy, 0, -700);
    place(player, 0, 0);
    player.aimDist = 0;
    const lean = new LeanDirector();
    const s = frames(lean, world, 240)!;
    expect(s.y).toBeLessThan(-60);
    const keepB = VIEW.pads[1] + VIEW.viewH * 0.12;
    expect(player.y + 20).toBeLessThanOrEqual(s.y + VIEW.viewH / 2 - keepB + 1e-6);
  });

  it('몸이 이미 화면 띠 안에 있으면 기울지 않는다(조준 앞서 보기만 남는다)', () => {
    const { world, player, boss } = bossFight();
    place(boss as SimEnemy, 0, 100);
    place(player, 0, -120);
    player.aimDist = 0;
    const box = bodyBox(boss, 0, 100);
    expect(box.y0).toBeGreaterThan(-120 - VIEW.viewH / 2 + VIEW.pads[0]);
    const s = frames(new LeanDirector(), world, 240)!;
    expect(s.x).toBeCloseTo(0, 3);
    expect(s.y).toBeCloseTo(-120, 3);
  });

  it('마지막 한 방이 들어가면 0.6초에 걸쳐 쓰러지는 우두머리 쪽으로 옮겨 가고, 몸이 걷히면 0.7초에 돌아와 손을 놓는다', () => {
    const { world, player, boss } = bossFight();
    place(boss as SimEnemy, 0, -300);
    place(player, 0, 200);
    const lean = new LeanDirector();
    frames(lean, world, 60);
    expect(lean.focusMix).toBe(0);
    beginBossDeath(world, boss as SimEnemy, 0, { kind: 'env', id: 'world' });
    frames(lean, world, Math.round((DEATH_EASE_IN * 0.5) / FRAME));
    expect(lean.focusMix).toBeGreaterThan(0.2);
    expect(lean.focusMix).toBeLessThan(0.8);
    frames(lean, world, Math.round((DEATH_EASE_IN * 0.5) / FRAME) + 2);
    expect(lean.focusMix).toBe(1);
    // 몸이 걷힌다
    (boss as SimEnemy).dead = true;
    frames(lean, world, Math.round(EASE_BACK / FRAME) + 2);
    expect(lean.focusMix).toBe(0);
    expect(frames(lean, world, 1)).toBeNull();
  });

  it('전조 · 울음 · 틈 동안은 밤손님 자리를 좁혀 더 기울고, 끝나면 천천히 풀린다', () => {
    const { world, player, boss } = bossFight();
    const e = boss as SimEnemy;
    place(e, 0, -900);
    place(player, 0, 0);
    player.aimDist = 0;
    e.anim = 'idle';
    e.crow = 0;
    expect(bossTell(boss)).toBe(false);
    const lean = new LeanDirector();
    const calm = frames(lean, world, 240)!;
    e.anim = 'windup';
    expect(bossTell(boss)).toBe(true);
    const tell = frames(lean, world, 90)!;
    expect(lean.tellMix).toBeGreaterThan(0.99);
    expect(tell.y).toBeLessThan(calm.y - 40);
    // 좁힌 자리에서도 밤손님은 아래 HUD 띠에서 3.5% 안쪽에 남는다
    const keepB = VIEW.pads[1] + VIEW.viewH * KEEP_Y_TELL;
    expect(player.y + 20).toBeLessThanOrEqual(tell.y + VIEW.viewH / 2 - keepB + 1e-6);
    // 전조가 끝나면 천천히 풀린다(한 프레임에 크게 튀지 않는다)
    e.anim = 'idle';
    let prev = tell.y;
    for (let i = 0; i < 180; i++) {
      const s = frames(lean, world, 1)!;
      expect(Math.abs(s.y - prev)).toBeLessThan(8);
      prev = s.y;
    }
    expect(lean.tellMix).toBeLessThan(0.1);
  });

  it('우두머리가 위 벽에 붙어 서면 위 여유(topRoom)를 내주고, 내려오면 천천히 거둔다', () => {
    const { world, player, boss } = bossFight();
    const e = boss as SimEnemy;
    const top = -world.arena.h / 2;
    // 위 여유 없이 볼 수 있는 가장 위: 싸움터 위끝에서 84 더
    const viewTop = top - 84;
    place(e, 0, top + e.radius);
    place(player, 0, top + 360);
    player.aimDist = 0;
    e.anim = 'idle';
    const lean = new LeanDirector();
    for (let i = 0; i < 120; i++) lean.update({ world, alpha: 1, dt: FRAME, view: VIEW, intro: false, calm: false, viewTop });
    const box = bodyBox(boss, e.x, e.y);
    const need = viewTop - (box.y0 - 12 - VIEW.pads[0]);
    expect(need).toBeGreaterThan(0);
    expect(lean.topRoom).toBeCloseTo(need, 0);
    // 내려오면 천천히 0 으로
    place(e, 0, top + 700);
    lean.update({ world, alpha: 1, dt: FRAME, view: VIEW, intro: false, calm: false, viewTop });
    expect(lean.topRoom).toBeGreaterThan(need * 0.9);
    for (let i = 0; i < 300; i++) lean.update({ world, alpha: 1, dt: FRAME, view: VIEW, intro: false, calm: false, viewTop });
    expect(lean.topRoom).toBe(0);
    // viewTop 을 주지 않으면 셈하지 않는다
    const plain = new LeanDirector();
    place(e, 0, top + e.radius);
    frames(plain, world, 60);
    expect(plain.topRoom).toBe(0);
  });

  it('쓰러질 때 둘이 한 화면에 들지 않으면 우두머리를 HUD 띠 끝에 붙이지 않고 띠 안쪽으로 띄운다', () => {
    const box = { x0: -80, y0: 800, x1: 80, y1: 1000 };
    const s = frameBoth(box, { x: 0, y: 0 }, VIEW);
    // 밤손님이 위에 있다: 몸 아래끝이 아래 HUD 띠 끝보다 위에, 몸 위끝은 위 HUD 띠 밑으로 들지 않는다
    expect(box.y1).toBeLessThan(s.y + VIEW.viewH / 2 - VIEW.pads[1] - 40);
    expect(box.y0).toBeGreaterThan(s.y - VIEW.viewH / 2 + VIEW.pads[0]);
  });

  it('쪽지가 닫히면 담기에서 기운 자리로 곧게 돌아온다: 밤손님 쪽으로 지나쳤다가 되돌아오지 않고, 넓히기도 같이 붙는다', () => {
    const { world, player, boss } = bossFight();
    const e = boss as SimEnemy;
    place(e, 0, -350);
    place(player, 0, 0);
    player.aimDist = 0;
    e.anim = 'idle';
    const lean = new LeanDirector();
    let fit = 1;
    const step = (intro: boolean): Spot => {
      const s = lean.update({ world, alpha: 1, dt: FRAME, view: { viewW: VIEW.viewW / fit, viewH: VIEW.viewH / fit, pads: [VIEW.pads[0] / fit, VIEW.pads[1] / fit] }, intro, calm: false })!;
      fit = s.fit ?? 1;
      return s;
    };
    let s = step(true);
    for (let i = 0; i < 90; i++) s = step(true);
    const start = s.y;
    expect(fit).toBe(1);
    const ys: number[] = [];
    for (let i = 0; i < 60 * 4; i++) ys.push(step(false).y);
    const end = ys[ys.length - 1]!;
    // 우두머리 쪽(위)에서 밤손님 쪽(아래)으로 돌아온다. 지나친 만큼이 몇 단위를 넘지 않는다
    expect(end).toBeGreaterThan(start + 100);
    expect(Math.max(...ys)).toBeLessThan(end + 3);
    // 돌아오기(EASE_BACK)가 끝날 때 넓히기도 거의 다 붙어 있다
    const atBack = Math.round(EASE_BACK / FRAME);
    lean.reset();
    fit = 1;
    for (let i = 0; i < 91; i++) step(true);
    for (let i = 0; i < atBack; i++) step(false);
    const fitBack = fit;
    for (let i = 0; i < 60 * 3; i++) step(false);
    expect(fitBack - fit).toBeLessThan(0.01);
  });

  it('단계가 바뀌어 들어서는 동안(무적)은 전조처럼 우두머리 쪽으로 더 기울고, 길어도 PHASE_SHOW 초면 푼다', () => {
    const { world, player, boss } = bossFight();
    const e = boss as SimEnemy;
    place(e, 0, -900);
    place(player, 0, 0);
    player.aimDist = 0;
    e.anim = 'idle';
    e.crow = 0;
    const lean = new LeanDirector();
    frames(lean, world, 240);
    expect(lean.tellMix).toBeLessThan(0.01);
    // 손님 기기의 복제본처럼 phaseT 는 흐르지 않아도, 단계 번호가 바뀐 것을 보고 센다
    e.boss!.phase = 1;
    e.boss!.phaseT = 0;
    e.boss!.invuln = true;
    frames(lean, world, 45);
    expect(lean.tellMix).toBeGreaterThan(0.9);
    // 들어서기가 끝나면(무적이 풀리면) 천천히 푼다
    e.boss!.invuln = false;
    frames(lean, world, 240);
    expect(lean.tellMix).toBeLessThan(0.05);
    // 무적이 오래 가도(지키기 따위) 단계가 바뀐 뒤 PHASE_SHOW 초까지만 센다
    e.boss!.phase = 2;
    e.boss!.invuln = true;
    frames(lean, world, Math.round((PHASE_SHOW + 3) / FRAME));
    expect(lean.tellMix).toBeLessThan(0.1);
  });

  it('움직임 줄이기에서는 쓰러짐 쪽으로 더 천천히 옮겨 간다', () => {
    const { world, boss } = bossFight();
    const fast = new LeanDirector();
    const slow = new LeanDirector();
    beginBossDeath(world, boss as SimEnemy, 0, { kind: 'env', id: 'world' });
    frames(fast, world, 18);
    frames(slow, world, 18, true);
    expect(slow.focusMix).toBeLessThan(fast.focusMix);
  });
});

describe('함께하기: 기기마다 제 밤손님을 두고 따로 셈한다', () => {
  it('손님 기기의 시선은 손님의 밤손님을 넉넉한 자리에 두고, 방장에서 우두머리가 쓰러지면 손님도 쓰러짐 쪽으로 옮겨 간다', () => {
    const tough = (c: RunConfig): void => {
      for (const m of c.metaMods) m.push({ stat: 'maxHp', add: 4000 }, { stat: 'regen', add: 50 });
    };
    const rig = makeRig({ players: 2, latencyMs: 60, jitterMs: 15, seed: 'lean-coop', tune: tough });
    const [host, guest] = rig.machines;
    expect(rig.until(() => host!.coop.run.phase === 'combat' && guest!.coop.run.phase === 'combat', 60 * 20)).toBe(true);
    rig.bots = false;
    const hw = host!.coop.run.world;
    const gw = guest!.coop.run.world;
    hw.director!.done = true;
    const ctx = enemyCtx(hw);
    for (const e of hw.enemies.slice()) if (!e.dead) ctx.expire(e);
    rig.until(() => gw.enemies.every((e) => e.dead), 120);
    const hb = spawnBoss(hw, 'ogol', 0, -700);
    expect(rig.until(() => gw.enemyById.get(hb.id) !== undefined && hb.boss!.introT <= 0, 60 * 8)).toBe(true);
    const gp = gw.localPlayer();
    expect(gp.slot).toBe(1);
    const lean = new LeanDirector();
    let s: Spot | null = null;
    for (let i = 0; i < 120; i++) {
      hw.bySlot[0]!.iframes = 9;
      hw.bySlot[1]!.iframes = 9;
      rig.tick();
      s = lean.update({ world: gw, alpha: 1, dt: FRAME, view: VIEW, intro: false, calm: false });
    }
    expect(s).not.toBeNull();
    // 손님의 밤손님이 넉넉한 자리 안에 있다(우두머리가 전조 중이면 좁힌 자리 안)
    const keepT = VIEW.pads[0] + VIEW.viewH * KEEP_Y_TELL;
    const keepB = VIEW.pads[1] + VIEW.viewH * KEEP_Y_TELL;
    expect(gp.y - 50).toBeGreaterThanOrEqual(s!.y - VIEW.viewH / 2 + keepT - 1e-6);
    expect(gp.y + 20).toBeLessThanOrEqual(s!.y + VIEW.viewH / 2 - keepB + 1e-6);
    expect(Math.abs(gp.x - s!.x)).toBeLessThanOrEqual(VIEW.viewW / 2 - VIEW.viewW * KEEP_X_TELL + 30 + 1e-6);
    // 방장에서 쓰러뜨린다 → 손님의 복제본도 체력 0 → 손님의 시선이 옮겨 간다
    for (let i = 0; i < 60 * 30 && hb.hp > 0; i++) {
      hw.bySlot[0]!.iframes = 9;
      hw.bySlot[1]!.iframes = 9;
      const def = (hb as SimEnemy).bossRun!.def;
      if (!hb.boss!.invuln && hb.boss!.phase === def.phases.length - 1) killAll(hw);
      else if (!hb.boss!.invuln) hb.hp = Math.min(hb.hp, def.phases[hb.boss!.phase]!.until * hb.maxHp - 1);
      rig.tick();
      lean.update({ world: gw, alpha: 1, dt: FRAME, view: VIEW, intro: false, calm: false });
    }
    expect(hb.hp).toBeLessThanOrEqual(0);
    for (let i = 0; i < 60; i++) {
      rig.tick();
      lean.update({ world: gw, alpha: 1, dt: FRAME, view: VIEW, intro: false, calm: false });
    }
    expect(lean.focusMix).toBe(1);
  });
});

