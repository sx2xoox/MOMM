/**
 * 함께하기의 남은 고장 (later): 손님에게 닿지 않던 것들.
 *  5. 우두머리의 몸 그림(단계 · 돌진 전조 · 쓰러지는 중)이 손님에게도 바뀐다 (syncBossLook)
 *  6. 제 수명대로 꺼지는 장판(outlive)이 편지에 실리고, 손님에서도 우두머리가 쓰러진 뒤 그림만 남는다
 *  7. 일찍 걷은 장판(zoneEnds)이 손님에서도 걷히고, 처치 없이 사라진 닭(expire)은 손님에서 처치로 세지 않는다
 *  8. 손님의 우두머리 막대가 방장이 받지 않은 타격으로 내려간 채 머물지 않는다
 *  9. 던진 탄(lob)의 낙하 전조가 손님에게도 보인다
 * 기기는 rig.ts 의 가짜 방 위에서 실제 편지(encodeFrame · decodeFrame)로 잇는다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import type { CoopGuest } from '@/net/coop';
import { decodeFrame, encodeFrame, KIND_HOST, type Frame } from '@/net/protocol';
import { HostReplica, PREDICT_TICKS, predictTicksFor } from '@/net/replica';
import { World } from '@/sim';
import { bossLookMark, spawnBoss } from '@/sim/boss';
import { applyStatus, damageEnemy } from '@/sim/damage';
import type { SimEnemy, SimProjectile, SimZone } from '@/sim/internal';
import type { NetZone } from '@/sim/net';
import { Bosses } from '@/sim/registry';
import { enemyCtx, killAll, playerCtx, testSpec } from '@/sim/testkit';
import type { Enemy, RunConfig } from '@/sim/types';
import { makeRig, type Machine, type Rig } from './rig';

/** 밤손님이 맞지 않게: 판을 오래 돌려도 쓰러지지 않는다 */
function tough(c: RunConfig): void {
  for (const m of c.metaMods) m.push({ stat: 'maxHp', add: 4000 }, { stat: 'regen', add: 50 });
}

interface Pair {
  rig: Rig;
  host: Machine;
  guest: Machine;
  hw: World;
  gw: World;
}

/** 기기마다 싸움 한 틱 뒤 · 편지를 보내기 전에 부른다 (손님이 제 기기에서 친 것처럼) */
let onStep: ((m: Machine) => void) | null = null;

/** 방장과 손님 하나가 싸움에 들어선 뒤, 길목의 닭을 걷고 내보내기를 멈춘다. 밤손님은 가만히 선다 */
function pair(seed: string, latencyMs = 60, jitterMs = 15): Pair {
  onStep = null;
  const rig = makeRig({ players: 2, latencyMs, jitterMs, seed, tune: tough, onStep: (m) => onStep?.(m) });
  const [host, guest] = rig.machines;
  expect(rig.until(() => host.coop.run.phase === 'combat' && guest.coop.run.phase === 'combat', 60 * 20)).toBe(true);
  rig.bots = false;
  const hw = host.coop.run.world;
  const gw = guest.coop.run.world;
  hw.director!.done = true;
  const ctx = enemyCtx(hw);
  for (const e of hw.enemies.slice()) if (!e.dead) ctx.expire(e);
  rig.until(() => gw.enemies.every((e) => e.dead), 120);
  return { rig, host, guest, hw, gw };
}

/** 밤손님을 지켜 둔다 (맞아도 다치지 않게) */
function guard(p: Pair): void {
  p.hw.bySlot[0]!.iframes = 9;
  p.gw.bySlot[1]!.iframes = 9;
}

const liveZone = (w: World, id: number): SimZone | undefined => (w.zones as SimZone[]).find((z) => z.id === id && !z.dead);

describe('5. 우두머리의 몸 그림이 손님에게도 바뀐다', () => {
  it('단계의 생김새와 쓰러지는 중 표시가 방장과 같은 정의다', () => {
    const p = pair('later-look');
    // 단계마다 생김새가 다른 우두머리
    const def = Bosses.all().find((b) => b.phases.some((ph, i) => i > 0 && ph.look !== undefined))!;
    expect(def).toBeDefined();
    const hb = spawnBoss(p.hw, def.id, 0, -260);
    expect(p.rig.until(() => p.gw.enemyById.get(hb.id) !== undefined && p.gw.enemyById.get(hb.id)!.boss!.introT <= 0 && hb.boss!.introT <= 0, 60 * 8)).toBe(true);
    const gb = p.gw.enemyById.get(hb.id)!;
    expect(gb.def).toBe(hb.def);
    // 단계를 넘긴다: 방장의 체력을 다음 단계의 문턱 아래로
    const phaseWithLook = def.phases.findIndex((ph, i) => i > 0 && ph.look !== undefined);
    let changed = false;
    for (let i = 0; i < 60 * 30 && !changed; i++) {
      guard(p);
      if (hb.boss!.phase < phaseWithLook && !hb.boss!.invuln) hb.hp = Math.min(hb.hp, def.phases[hb.boss!.phase]!.until * hb.maxHp - 1);
      p.rig.tick();
      changed = gb.boss!.phase === phaseWithLook && gb.anim !== 'spawn' && hb.anim !== 'spawn';
    }
    expect(changed).toBe(true);
    p.rig.until(() => gb.def === hb.def, 30);
    expect(gb.def).toBe(hb.def);
    expect(gb.def.look).not.toBe(Bosses.get(def.id).look);
    // 쓰러지는 중: 몸 그림에 'down' 표시
    for (let i = 0; i < 60 * 20 && hb.hp > 0; i++) {
      guard(p);
      if (!hb.boss!.invuln && hb.boss!.phase === def.phases.length - 1) killAll(p.hw);
      else if (!hb.boss!.invuln) hb.hp = Math.min(hb.hp, def.phases[hb.boss!.phase]!.until * hb.maxHp - 1);
      p.rig.tick();
    }
    expect(hb.hp).toBeLessThanOrEqual(0);
    expect(bossLookMark(hb.def.look)).toBe('down');
    expect(p.rig.until(() => gb.dead || bossLookMark(gb.def.look) === 'down', 60)).toBe(true);
    expect(bossLookMark(gb.def.look)).toBe('down');
  });
});

describe('6. 제 수명대로 꺼지는 장판 (outlive)', () => {
  const zone = (over: Partial<NetZone> = {}): NetZone => ({
    id: 77,
    team: 1,
    ownerId: 20,
    x: 10,
    y: -20,
    angle: 0,
    shape: { kind: 'circle', r: 60 },
    visual: 'wind',
    color: null,
    delay: 0.45,
    duration: 3,
    tick: 0.5,
    damage: 9,
    status: null,
    follow: false,
    grow: 0,
    slow: 0.4,
    sweep: false,
    attacker: 'huindak',
    ...over,
  });

  it('편지에 실려 가고, 그것을 모르는 옛 판은 같은 바이트를 읽고 끝 토막에서 멈춘다', () => {
    const plain: Frame = { kind: KIND_HOST, tick: 9, fight: 3, enemyZones: [zone({ id: 77 }), zone({ id: 78 })], zones: [zone({ id: 79, team: 0 })], props: [4] };
    const marked: Frame = { ...plain, enemyZones: [zone({ id: 77, outlive: true }), zone({ id: 78 })], zones: [zone({ id: 79, team: 0, outlive: true })] };
    const back = decodeFrame(encodeFrame(marked));
    expect(back.enemyZones!.map((z) => z.outlive === true)).toEqual([true, false]);
    expect(back.zones![0]!.outlive).toBe(true);
    expect('zoneMarks' in back).toBe(false);
    expect(decodeFrame(encodeFrame(plain)).enemyZones!.some((z) => z.outlive !== undefined)).toBe(false);
    // 표시는 끝 토막(24)으로만 붙는다: 앞의 바이트는 표시 없는 편지와 같다 (옛 판은 24 를 모르니 거기서 멈춘다)
    const a = new Uint8Array(encodeFrame(plain));
    const b = new Uint8Array(encodeFrame(marked));
    expect([...b.subarray(0, a.length)]).toEqual([...a]);
    expect(b[a.length]).toBe(24);
    // 일찍 걷은 장판(25)도 끝에 붙는다
    const c = new Uint8Array(encodeFrame({ ...marked, zoneEnds: [78] }));
    expect([...c.subarray(0, b.length)]).toEqual([...b]);
    expect(c[b.length]).toBe(25);
  });

  it('손님 기기에서 우두머리가 쓰러져 걷을 때: 깔린 것은 그림만 남고 힘이 빠진다. 전조 중인 것 · 표시 없는 것은 걷힌다', () => {
    const guest = new World({ seed: 5, isHost: false });
    for (let slot = 0; slot < 2; slot++) guest.addPlayer({ slot, name: `손님${slot + 1}`, charId: 'jokjebi', local: slot === 1, metaMods: [], perks: [] });
    guest.outbox.enabled = true;
    guest.beginCombat(testSpec({ seed: 21, objective: 'boss' }));
    const gb = guest.spawnReplicaEnemy({ id: 40, defId: 'huindak', boss: true, x: 0, y: -300, maxHp: 1000, flockId: -1, rank: 0, leader: false, elite: false, affixes: [], scale: 1, spawnT: 0 })!;
    const boss = (hp: number, invuln: boolean) => ({ id: gb.id, x: 0, y: -300, hp, anim: 'idle' as const, facing: 1 as const, crow: 0, afflicted: 0, boss: { phase: 1, invuln, introT: 0, bark: null, barkT: 0 } });
    guest.applyEnemyState(boss(100, false));
    // 편지를 거쳐 온 장판 셋: 깔린 outlive · 전조 중인 outlive · 표시 없는 것
    const f = decodeFrame(
      encodeFrame({
        kind: KIND_HOST,
        tick: 1,
        fight: 1,
        enemyZones: [zone({ id: 71, ownerId: gb.id, outlive: true }), zone({ id: 72, ownerId: gb.id, delay: 4, outlive: true }), zone({ id: 73, ownerId: gb.id })],
      }),
    );
    for (const n of f.enemyZones!) guest.spawnRemoteZone(n);
    for (let i = 0; i < 40; i++) guest.step([null, null]);
    expect(liveZone(guest, 71)!.age).toBeGreaterThan(0.45);
    // 우두머리가 쓰러지기 시작했다는 스냅숏 (체력 0 · 무적): 다음 틱 머리에 걷는다
    guest.applyEnemyState(boss(0, true));
    guest.step([null, null]);
    const kept = liveZone(guest, 71)!;
    expect(kept).toBeDefined();
    expect(kept.damage).toBe(0);
    expect(kept.slow).toBe(0);
    expect(kept.status).toBeNull();
    expect(kept.visual).toBe('wind');
    expect(liveZone(guest, 72)).toBeUndefined();
    expect(liveZone(guest, 73)).toBeUndefined();
    // 제 수명(3초)대로 꺼진다
    for (let i = 0; i < 60 * 3; i++) guest.step([null, null]);
    expect(liveZone(guest, 71)).toBeUndefined();
  });
});

describe('7. 일찍 걷은 장판 · 처치 없이 사라진 닭', () => {
  it('방장이 일찍 걷은 닭의 장판은 손님에서도 걷히고, 손님이 일찍 걷은 제 장판은 방장에서도 걷힌다', () => {
    const p = pair('later-ends');
    const ectx = enemyCtx(p.hw);
    const z = ectx.zone(null, { x: 100, y: 100, shape: { kind: 'circle', r: 50 }, visual: 'telegraph', delay: 5, duration: 2, damage: 5 });
    expect(p.rig.until(() => liveZone(p.gw, z.id) !== undefined, 60)).toBe(true);
    ectx.endZone(z);
    expect(p.rig.until(() => liveZone(p.gw, z.id) === undefined, 60)).toBe(true);
    // 깔고 걷기가 한 편지에 같이 가도 걷힌다
    const z2 = ectx.zone(null, { x: -100, y: 100, shape: { kind: 'circle', r: 50 }, visual: 'telegraph', delay: 5, duration: 2, damage: 5 });
    ectx.endZone(z2);
    for (let i = 0; i < 40; i++) {
      p.rig.tick();
      expect(liveZone(p.gw, z2.id)).toBeUndefined();
    }
    // 손님의 장판 → 방장
    const gp = p.gw.bySlot[1]!;
    expect((p.guest.coop as CoopGuest).run.world).toBe(p.gw);
    const own = playerCtx(gp);
    const mine = own.zone({ x: gp.x, y: gp.y, shape: { kind: 'circle', r: 40 }, visual: 'ink', duration: 6, damage: 1 });
    expect(p.rig.until(() => liveZone(p.hw, mine.id) !== undefined, 60)).toBe(true);
    own.endZone(mine);
    expect(p.rig.until(() => liveZone(p.hw, mine.id) === undefined, 60)).toBe(true);
  });

  it('endZone 을 거치지 않고 걷힌 장판(우두머리의 단계가 바뀔 때 걷는 것)도 손님에서 걷히고, 제 수명대로 꺼진 것은 싣지 않는다', () => {
    const p = pair('later-phase-ends');
    const def = Bosses.all().find((b) => b.phases.length > 1)!;
    const hb = spawnBoss(p.hw, def.id, 0, -260);
    expect(p.rig.until(() => p.gw.enemyById.get(hb.id) !== undefined && hb.boss!.introT <= 0 && !hb.boss!.invuln, 60 * 8)).toBe(true);
    // 우두머리에 붙은 긴 전조 (단계가 바뀌면 방장은 이것을 z.dead 로 바로 걷는다: boss.ts enterPhase)
    const ectx = enemyCtx(p.hw);
    const z = ectx.zone(hb, { x: hb.x, y: hb.y, shape: { kind: 'circle', r: 60 }, visual: 'telegraph', delay: 20, duration: 2, damage: 5, follow: true });
    // 제 수명대로 꺼질 짧은 것
    const short = ectx.zone(null, { x: 300, y: 300, shape: { kind: 'circle', r: 30 }, visual: 'telegraph', delay: 0.2, duration: 0.1, damage: 1 });
    expect(p.rig.until(() => liveZone(p.gw, z.id) !== undefined && liveZone(p.gw, short.id) !== undefined, 60)).toBe(true);
    const sent: number[] = [];
    const ob = p.hw.outbox;
    const push = ob.zoneEnds.push.bind(ob.zoneEnds);
    ob.zoneEnds.push = (...ids: number[]): number => {
      sent.push(...ids);
      return push(...ids);
    };
    const phase0 = hb.boss!.phase;
    let gone = false;
    for (let i = 0; i < 60 * 10 && !gone; i++) {
      guard(p);
      if (hb.boss!.phase === phase0 && !hb.boss!.invuln) hb.hp = Math.min(hb.hp, def.phases[phase0]!.until * hb.maxHp - 1);
      p.rig.tick();
      gone = hb.boss!.phase !== phase0 && liveZone(p.hw, z.id) === undefined && liveZone(p.gw, z.id) === undefined;
    }
    expect(hb.boss!.phase).not.toBe(phase0);
    expect(liveZone(p.hw, z.id)).toBeUndefined();
    expect(gone).toBe(true);
    expect(sent).toContain(z.id);
    expect(sent).not.toContain(short.id);
  });

  it('expire: 손님에서 사라지되 터지는 연출 · 처치 셈 · 떨어뜨리기가 없다', () => {
    const fxSeen: string[] = [];
    const p = pair('later-expire');
    const ectx = enemyCtx(p.hw);
    const gp = p.gw.bySlot[1]!;
    const e = ectx.spawn('byeongari', gp.x + 200, gp.y, { spawnT: 0 })!;
    expect(p.rig.until(() => p.gw.enemyById.get(e.id) !== undefined, 60)).toBe(true);
    const killsH = p.host.kills.length;
    const killsG = p.guest.kills.length;
    const pickupsG = p.gw.pickups.filter((k) => !k.dead).length;
    const onKill = gp.kills;
    // 손님 기기의 연출을 엿본다 (rig 는 틱마다 fx 를 비운다)
    const orig = p.rig.tick;
    const watch = (): void => {
      for (const f of p.gw.fx) fxSeen.push(f.kind);
    };
    ectx.expire(e);
    for (let i = 0; i < 40; i++) {
      // 손님 틱 뒤 · fx 를 비우기 전에 본다
      const g = p.guest.coop;
      g.update();
      g.beforeTick();
      g.run.step([null, null]);
      watch();
      g.afterTick();
      p.gw.fx.length = 0;
      // 방장
      const h = p.host.coop;
      h.update();
      h.beforeTick();
      h.run.step([null, null]);
      h.afterTick();
      p.hw.fx.length = 0;
      p.rig.scheduler.advance(1000 / 60);
    }
    void orig;
    const ge = p.gw.enemyById.get(e.id);
    expect(ge === undefined || ge.dead).toBe(true);
    expect(p.host.kills.length).toBe(killsH);
    expect(p.guest.kills.length).toBe(killsG);
    expect(gp.kills).toBe(onKill);
    expect(p.gw.pickups.filter((k) => !k.dead).length).toBe(pickupsG);
    expect(fxSeen.filter((k) => k === 'kill' || k === 'killBig')).toEqual([]);
  });
});

describe('8. 손님의 우두머리 막대', () => {
  it('미리 깎는 시간은 왕복에 맞춰 늘고 상한이 있다', () => {
    expect(predictTicksFor(null)).toBe(PREDICT_TICKS);
    expect(predictTicksFor(20)).toBe(PREDICT_TICKS);
    expect(predictTicksFor(400)).toBeGreaterThan(PREDICT_TICKS);
    expect(predictTicksFor(5000)).toBe(90);
  });

  /** 우두머리를 마지막 단계로 보내고 방장 체력을 frac 만 남긴다. 손님 막대가 방장과 같아질 때까지 */
  const lastPhase = (p: Pair, id: string, frac: number): { hb: SimEnemy; gb: SimEnemy } => {
    const def = Bosses.get(id);
    const hb = spawnBoss(p.hw, id, 0, -260) as SimEnemy;
    expect(p.rig.until(() => hb.boss!.introT <= 0 && (p.gw.enemyById.get(hb.id)?.boss?.introT ?? 1) <= 0, 60 * 8)).toBe(true);
    const gb = p.gw.enemyById.get(hb.id)! as SimEnemy;
    const last = def.phases.length - 1;
    for (let i = 0; i < 60 * 30 && hb.boss!.phase < last; i++) {
      guard(p);
      if (!hb.boss!.invuln) hb.hp = Math.min(hb.hp, def.phases[hb.boss!.phase]!.until * hb.maxHp - 1);
      p.rig.tick();
    }
    expect(hb.boss!.phase).toBe(last);
    expect(p.rig.until(() => !hb.boss!.invuln && gb.boss!.phase === last && !gb.boss!.invuln, 60 * 10)).toBe(true);
    hb.hp = hb.maxHp * frac;
    expect(p.rig.until(() => Math.abs(gb.hp - hb.hp) < 1e-6, 60)).toBe(true);
    return { hb, gb };
  };

  /** 손님이 제 기기에서 우두머리를 친다 (방장에게 타격을 알리고 막대를 미리 깎는다) */
  const guestHits = (p: Pair, gb: SimEnemy, when: (tick: number) => boolean): void => {
    let n = 0;
    onStep = (m) => {
      if (m !== p.guest) return;
      if (when(n++) && !gb.dead) playerCtx(p.gw.bySlot[1]!).hit(gb, { damage: 1e6, raw: true });
    };
  };

  it('방장이 받지 않은 타격(무적)으로 내려간 막대는 방장의 체력으로 돌아온다. 방장보다 높게는 보이지 않는다', () => {
    const p = pair('later-bar', 150, 40);
    // 달걀귀신의 끝: 방장에는 1.22% 가 남았다
    const { hb, gb } = lastPhase(p, 'dalgyalgwisin', 0.0122);
    // 방장에서는 무적이 되었는데 손님은 아직 모른다: 손님이 "쓰러뜨렸다"고 미리 깎는다
    hb.boss!.invuln = true;
    guestHits(p, gb, (i) => i < 3);
    let above = 0;
    let lowRun = 0;
    let low = 0;
    for (let i = 0; i < 60 * 5; i++) {
      guard(p);
      // 방장은 계속 무적이다 (무늬가 풀지 않게 붙든다)
      hb.boss!.invuln = true;
      p.rig.tick();
      above = Math.max(above, gb.hp - hb.hp);
      lowRun = hb.hp - gb.hp > 0.03 * hb.maxHp * 0.0122 + 1e-6 ? lowRun + 1 : 0;
      low = Math.max(low, lowRun);
    }
    onStep = null;
    // 막대는 내려갔다가(미리 깎기) 방장 체력으로 돌아왔고, 방장보다 높게는 보이지 않았다
    expect(low).toBeGreaterThan(0);
    expect(Math.abs(gb.hp - hb.hp)).toBeLessThan(1e-6);
    expect(above).toBeLessThan(1e-6);
    // 손님이 무적을 보면 곧장 방장의 체력으로 돌아간다: 0.5초 넘게 낮은 채 머물지 않는다 (예전: 4.5초.
    // 무적을 보고도 미리 깎기의 시한을 기다리면 40틱 남짓)
    expect(low).toBeLessThanOrEqual(30);
  });

  it('무적이 없어도: 방장이 받지 않은 미리 깎기는 시한이 지나면 돌아온다 (계속 쳐도 시한이 늘지 않는다)', () => {
    const p = pair('later-bar2', 60, 10);
    const { hb, gb } = lastPhase(p, 'dalgyalgwisin', 0.4);
    const keep = hb.hp;
    // 방장은 이 우두머리에 온 손님의 타격을 받지 않는다 (막기가 기기마다 어긋난 셈)
    const hw = p.hw as World & { applyRemoteHits: World['applyRemoteHits'] };
    const orig = hw.applyRemoteHits.bind(hw);
    hw.applyRemoteHits = (hits) => orig(hits.filter((h) => h.enemyId !== hb.id));
    guestHits(p, gb, (i) => i % 6 === 0 && i < 60 * 3);
    let run = 0;
    let stuck = 0;
    let dips = 0;
    for (let i = 0; i < 60 * 4; i++) {
      guard(p);
      // 숨바꼭질(무적)이 끼면 손님이 제 기기에서 치지 못해 쉬지 않고 치는 내내를 보지 못한다: 방장에서 무적을 풀어 둔다
      hb.boss!.invuln = false;
      p.rig.tick();
      expect(hb.hp).toBe(keep);
      if (run === 0 && keep - gb.hp > 0.03 * hb.maxHp) dips++;
      run = keep - gb.hp > 0.03 * hb.maxHp ? run + 1 : 0;
      stuck = Math.max(stuck, run);
    }
    onStep = null;
    hw.applyRemoteHits = orig;
    expect(stuck).toBeGreaterThan(0);
    // 예전: 손님이 치는 내내(3초) 막대가 바닥에 머물렀다. 이제는 시한만큼 내려갔다가 돌아오고, 한동안 방장의 체력만 따른다
    expect(stuck).toBeLessThanOrEqual(predictTicksFor((p.guest.coop as CoopGuest).rtt.get(0) ?? null) + 12);
    // 받지 않은 뒤 한동안(holdOff) 미리 깎지 않는다: 3초를 쳐도 세 번 넘게 내려가지 않는다 (holdOff 가 없으면 다섯 번)
    expect(dips).toBeLessThanOrEqual(3);
    expect(Math.abs(gb.hp - keep)).toBeLessThan(1e-6);
  });

  it('저주 걸린 우두머리: 손님은 저주의 세기를 모르니, 미리 깎는 피해가 방장이 실제로 깎는 것보다 크지 않다', () => {
    const p = pair('later-curse', 60, 10);
    const { hb, gb } = lastPhase(p, 'dalgyalgwisin', 0.6);
    // 방장의 우두머리에 약한 저주 (받는 피해 +20%). 손님에게는 "걸렸다"는 비트만 간다
    applyStatus(p.hw, hb, 'curse', 0.2, 10, 1, 0);
    expect(hb.statuses.curse!.t).toBeGreaterThan(0);
    expect(p.rig.until(() => (gb.statuses.curse?.t ?? 0) > 0, 60)).toBe(true);
    const before = hb.hp;
    const dmg = 0.05 * hb.maxHp;
    let n = 0;
    onStep = (m) => {
      if (m === p.guest && n++ === 0) playerCtx(p.gw.bySlot[1]!).hit(gb, { damage: dmg, raw: true });
    };
    let lowest = Infinity;
    for (let i = 0; i < 60 * 2; i++) {
      guard(p);
      // 숨바꼭질(무적)이 끼어 방장이 타격을 받지 않는 일이 없게
      hb.boss!.invuln = false;
      p.rig.tick();
      lowest = Math.min(lowest, gb.hp);
    }
    onStep = null;
    // 방장은 저주만큼 더 깎았다 (세기 0.2)
    expect(before - hb.hp).toBeCloseTo(dmg * 1.2, 3);
    // 손님의 막대는 방장이 깎은 것보다 내려가지 않았다 (예전: 세기 1 로 보아 곱절을 미리 깎았다)
    expect(lowest).toBeGreaterThanOrEqual(hb.hp - 1e-6);
    expect(Math.abs(gb.hp - hb.hp)).toBeLessThan(1e-6);
  });
});

describe('9. 던진 탄의 낙하 전조가 손님에게도 보인다', () => {
  interface LobSeen {
    /** 방장에 선 전조 (편지 하나 안에서 깔리고 걷힌 것은 빼고) */
    host: number;
    /** 그 가운데 손님에게 같은 번호 · 자리 · 크기 · 시간으로 선 것 */
    guest: number;
    missed: string[];
  }

  /** 방장의 낙하 전조(탄에 묶인 원)마다 손님에게 같은 전조가 서는가. 열쇠는 탄 정의 @ 체공 시간 */
  const watchLobs = (p: Pair, projs: readonly string[], ticks: number, each?: (i: number) => void): Map<string, LobSeen> => {
    const seen = new Map<string, LobSeen>();
    const pending = new Map<number, { key: string; z: SimZone; x: number; y: number; delay: number; r: number; at: number }>();
    for (let i = 0; i < ticks; i++) {
      guard(p);
      each?.(i);
      p.rig.tick();
      for (const pr of p.hw.projectiles as SimProjectile[]) {
        const t = pr.tell as SimZone | null;
        if (pr.dead || t === null || projs.indexOf(pr.defId) < 0 || pending.has(t.id)) continue;
        pending.set(t.id, { key: `${pr.defId}@${pr.airtime.toFixed(2)}`, z: t, x: t.x, y: t.y, delay: t.delay, r: (t.shape as { r: number }).r, at: i });
      }
      for (const [id, w] of pending) {
        const gz = (p.gw.zones as SimZone[]).find((z) => z.id === id && !z.dead);
        const s = seen.get(w.key) ?? { host: 0, guest: 0, missed: [] };
        seen.set(w.key, s);
        if (gz !== undefined) {
          expect(gz.team).toBe(1);
          expect(gz.visual).toBe('telegraph');
          expect(gz.x).toBeCloseTo(w.x, 3);
          expect(gz.y).toBeCloseTo(w.y, 3);
          expect(gz.delay).toBeCloseTo(w.delay, 3);
          expect((gz.shape as { r: number }).r).toBeCloseTo(w.r, 3);
          s.host++;
          s.guest++;
          pending.delete(id);
        } else if (i - w.at > 60) {
          s.host++;
          s.missed.push(`#${id} age ${w.z.age.toFixed(2)}/${w.delay.toFixed(2)} dead ${w.z.dead}`);
          pending.delete(id);
        }
      }
    }
    return seen;
  };

  const check = (seen: Map<string, LobSeen>, want: readonly string[]): void => {
    const keys = [...seen.keys()];
    for (const w of want) expect(keys.some((k) => k.startsWith(w)), `${w}: ${keys.join(',')}`).toBe(true);
    for (const [k, s] of seen) {
      expect(s.host, k).toBeGreaterThan(0);
      expect(s.missed, k).toEqual([]);
      expect(s.guest, k).toBe(s.host);
    }
  };

  /** 우두머리를 밤손님에게서 떼어 둔다 (멀리서 던지는 무늬가 나오게) */
  const keepAway = (p: Pair, b: Enemy): void => {
    const gp = p.gw.bySlot[1]!;
    const e = b as SimEnemy;
    e.x = gp.x;
    e.y = Math.max(-p.hw.arena.h / 2 + 120, gp.y - 460);
  };

  it('알할멈: 알 던지기 · 알비', () => {
    const p = pair('later-lob-alhalmeom');
    const gp = p.gw.bySlot[1]!;
    const hb = spawnBoss(p.hw, 'alhalmeom', gp.x, gp.y - 280);
    const def = Bosses.get('alhalmeom');
    const start = p.rig.ticks;
    // 처음 40초는 첫 단계(알 던지기), 그 뒤로는 둘째 단계(알비가 든다)
    const seen = watchLobs(p, ['eb.egg'], 60 * 100, () => {
      keepAway(p, hb);
      if (hb.boss!.phase === 0 && !hb.boss!.invuln && hb.boss!.introT <= 0 && p.rig.ticks - start > 60 * 40) hb.hp = Math.min(hb.hp, def.phases[0]!.until * hb.maxHp - 1);
      if (hb.boss!.phase >= 1) hb.hp = Math.max(hb.hp, def.phases[1]!.until * hb.maxHp + 1);
    });
    check(seen, ['eb.egg@0.90', 'eb.egg@1.10']);
  });

  it('가마솥: 국자로 퍼 던지는 국물 · 뚜껑잡이의 뚜껑', () => {
    const p = pair('later-lob-gamasot');
    const gp = p.gw.bySlot[1]!;
    const hb = spawnBoss(p.hw, 'gamasot', gp.x, gp.y - 280);
    let downed = 0;
    const seen = watchLobs(p, ['eb.broth', 'eb.lid'], 60 * 60, (i) => {
      if (i < 60 * 40) keepAway(p, hb);
      // 뚜껑잡이를 하나씩 쓰러뜨린다: 쓰러지면 뚜껑이 날아간다
      if (i % (60 * 8) === 60 * 6 && downed < 3) {
        const t = p.hw.enemies.find((e) => !e.dead && e.defId === 'ttukkeongjabi' && e.spawnT <= 0);
        if (t) {
          damageEnemy(p.hw, t as SimEnemy, t.hp + 1, 0, { kind: 'env', id: 'test' }, 'phys', false, 0, 0, null, 0, false);
          downed++;
        }
      }
    });
    check(seen, ['eb.broth', 'eb.lid']);
  });

  it('반반: 양념 뿌리기', () => {
    const p = pair('later-lob-banban');
    const gp = p.gw.bySlot[1]!;
    spawnBoss(p.hw, 'banban', gp.x, gp.y - 280);
    check(watchLobs(p, ['eb.sauce'], 60 * 40), ['eb.sauce']);
  });

  it('양념닭', () => {
    const p = pair('later-lob-yangnyeom');
    const gp = p.gw.bySlot[1]!;
    enemyCtx(p.hw).spawn('yangnyeom', gp.x + 260, gp.y, { spawnT: 0 });
    check(watchLobs(p, ['eb.sauce'], 60 * 40), ['eb.sauce']);
  });
});
