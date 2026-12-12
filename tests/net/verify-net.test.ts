/**
 * 함께하기 검증 (net-verify): 지연 150ms · 흔들림 40ms 위에서 한 경을 우두머리까지, 고르기의 시한, 방장 · 손님이 나감,
 * 쓰러짐, 알 · 소품, 많은 닭의 대역폭, 깨진 편지. 깨뜨리려고 쓴 시험이다.
 */
import '@/content';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { startRelay, type Relay, type RelayOptions } from '../../server/relay';
import { createLobby, KIT_WAIT_MS, type Lobby, type NetBegin } from '@/net/session';
import { connectRelay, LoopbackRoom, ManualScheduler, RelayFailure, type LoopbackTransport } from '@/net/transport';
import { Run as RunClass } from '@/sim/run';
import type { CoopGuest } from '@/net/coop';
import { FORCE_GRACE_MS, ROUND_TIMEOUT_MS } from '@/net/coop';
import { encodeControl, encodeFrame, encodePing, KIND_HOST, KIND_PING, PROTOCOL_VERSION } from '@/net/protocol';
import { hurtPlayer } from '@/sim/damage';
import { layEgg, spawnEnemy } from '@/sim/enemies';
import type { SimPlayer } from '@/sim/internal';
import { Enemies } from '@/sim/registry';
import type { Run } from '@/sim/run';
import type { NodeKind, RunConfig } from '@/sim/types';
import { freeChars, makeRig, TICK_MS, type Machine, type Rig, type RigOptions } from './rig';

const LAT = 150;
const JIT = 40;

/** 봇이 한 경을 버티게: 체력과 힘을 넉넉히 */
function tough(c: RunConfig): void {
  for (const m of c.metaMods) m.push({ stat: 'maxHp', add: 400 }, { stat: 'damage', pct: 0.5 }, { stat: 'regen', add: 2 });
}

/** 지도의 다음 길목 가운데 이 종류를 먼저 */
function prefer(order: NodeKind[]) {
  return (run: Run): number | null => {
    const at = run.map.at;
    const nexts = at < 0 ? run.map.nodes.filter((n) => n.col === 0) : (run.map.nodes[at]?.next ?? []).map((id) => run.map.nodes[id]!);
    for (const k of order) {
      const n = nexts.find((x) => x.kind === k);
      if (n) return n.id;
    }
    return null;
  };
}

interface Watch {
  errNow: number;
  errAt: number;
  samples: number;
  /** 방장이 자리마다 장부에 올린 줍기 */
  goneTo: number[];
  propsHost: number;
  bossPhaseHost: number;
  bossPhaseGuest: number;
  bossBarkGuest: number;
  /** 손님의 우두머리 막대가 방장의 체력(손님이 보여 주는 때의)보다 높게 오른 수. 잘못 내려갔다가 방장 체력까지 돌아오는 것은 세지 않는다 */
  bossUps: number;
  /** 막대가 되돌아온 수 (방장 체력까지) */
  bossBack: number;
  bossTicks: number;
  /** 손님의 막대가 방장의 체력에서 3% 넘게 벗어난 채 이어진 가장 긴 틱 수 */
  bossDrift: number;
  mismatched: number;
}

/** 방장 · 첫 손님을 지켜본다 (rig 의 onStep 에 건다) */
function watcher(players: number): { wt: Watch; onStep: (m: Machine) => void; bind: (rig: Rig) => void } {
  const wt: Watch = {
    errNow: 0,
    errAt: 0,
    samples: 0,
    goneTo: Array.from({ length: players }, () => 0),
    propsHost: 0,
    bossPhaseHost: -1,
    bossPhaseGuest: -1,
    bossBarkGuest: 0,
    bossUps: 0,
    bossBack: 0,
    bossTicks: 0,
    bossDrift: 0,
    mismatched: 0,
  };
  /** 방장 틱 → 우두머리 체력 (손님이 보여 주는 때의 방장 체력을 찾는다) */
  const bossHist = new Map<number, number>();
  let driftRun = 0;
  const hist = new Map<number, Map<number, { x: number; y: number }>>();
  let rig: Rig | null = null;
  let lastBossHp = -1;
  let lastHostBossHp = -1;
  const onStep = (m: Machine): void => {
    if (rig === null) return;
    const [host, guest] = rig.machines;
    const hr = host.coop.run;
    const w = m.coop.run.world;
    if (m === host) {
      const o = w.outbox;
      for (const g of o.pickupGone) if (g.slot >= 0) wt.goneTo[g.slot]++;
      wt.propsHost += o.propBreaks.length;
      const snap = new Map<number, { x: number; y: number }>();
      for (const e of w.enemies) if (!e.dead) snap.set(e.id, { x: e.x, y: e.y });
      hist.set(w.tick, snap);
      hist.delete(w.tick - 120);
      const hb0 = w.combat.bossId >= 0 ? w.enemyById.get(w.combat.bossId) : undefined;
      if (hb0?.boss) wt.bossPhaseHost = Math.max(wt.bossPhaseHost, hb0.boss.phase);
      if (hb0?.boss) bossHist.set(w.tick, hb0.hp);
      bossHist.delete(w.tick - 240);
      // 손님의 우두머리 막대는 손님 틱이 다 끝난 뒤(그림을 그릴 때)의 값으로 본다: 방장 틱은 손님 틱 뒤에 온다
      watchGuestBoss();
      return;
    }
    if (m !== guest) return;
    stepGuest();
  };
  const watchGuestBoss = (): void => {
    if (rig === null) return;
    const [host, guest] = rig.machines;
    const hr = host.coop.run;
    const w = guest.coop.run.world;
    const b = w.combat.bossId >= 0 ? w.enemyById.get(w.combat.bossId) : undefined;
    if (b?.boss && !b.dead) {
      wt.bossTicks++;
      wt.bossPhaseGuest = Math.max(wt.bossPhaseGuest, b.boss.phase);
      if (b.boss.bark !== null && b.boss.barkT > 0) wt.bossBarkGuest++;
      const hb = hr.world.enemyById.get(b.id);
      const hostHp = hb ? hb.hp : -1;
      // 손님이 보여 주는 때(늦은 시계)의 방장 체력: 스냅숏 사이를 보간하므로 앞뒤 스냅숏 간격만큼 넉넉히 본다
      const at = (guest.coop as CoopGuest).replica.playout.at;
      let thenHi = -1;
      let thenAt = -1;
      for (let k = Math.floor(at) - 6; k <= Math.ceil(at) + 1; k++) {
        const v = bossHist.get(k);
        if (v !== undefined) thenHi = Math.max(thenHi, v);
      }
      for (let k = Math.round(at); k >= Math.round(at) - 8 && thenAt < 0; k--) thenAt = bossHist.get(k) ?? -1;
      // 막대가 오를 때: 방장의 체력(그때의)까지 되돌아오는 것만 된다. 그보다 높이 오르면 되오름이다
      if (lastBossHp >= 0 && b.hp > lastBossHp + 1e-6 && !(hostHp > lastHostBossHp + 1e-6)) {
        if (thenHi >= 0 && b.hp <= thenHi + 1e-6) wt.bossBack++;
        else {
          wt.bossUps++;
          console.log(`[verify] 막대 되오름 ${lastBossHp.toFixed(1)} → ${b.hp.toFixed(1)} (그때의 방장 ${thenHi.toFixed(1)}, 지금 ${hostHp.toFixed(1)}, 무적 ${b.boss.invuln}, 단계 ${b.boss.phase})`);
        }
      }
      // 막대와 방장의 체력(그때의)이 3% 넘게 벌어진 채 이어지는 틱
      if (thenAt >= 0 && Math.abs(b.hp - thenAt) > 0.03 * b.maxHp) driftRun++;
      else driftRun = 0;
      wt.bossDrift = Math.max(wt.bossDrift, driftRun);
      lastBossHp = b.hp;
      lastHostBossHp = hostHp;
    } else {
      lastBossHp = -1;
      driftRun = 0;
    }
  };
  const stepGuest = (): void => {
    if (rig === null) return;
    const [host, guest] = rig.machines;
    const hr = host.coop.run;
    const w = guest.coop.run.world;
    const gr = guest.coop.run;
    if (hr.phase !== 'combat' || gr.phase !== 'combat') return;
    if (gr.map.at !== hr.map.at) wt.mismatched++;
    const at = Math.floor((guest.coop as CoopGuest).replica.playout.at);
    const then = hist.get(at);
    for (const e of w.enemies) {
      if (e.dead || e.auth) continue;
      const h = hr.world.enemyById.get(e.id);
      if (h === undefined || h.dead) continue;
      wt.errNow += Math.hypot(h.x - e.x, h.y - e.y);
      const p = then?.get(e.id);
      if (p !== undefined) wt.errAt += Math.hypot(p.x - e.x, p.y - e.y);
      wt.samples++;
    }
  };
  return { wt, onStep, bind: (r) => (rig = r) };
}

function watchedRig(o: RigOptions): { rig: Rig; wt: Watch } {
  const w = watcher(o.players);
  const rig = makeRig({ ...o, onStep: w.onStep });
  w.bind(rig);
  return { rig, wt: w.wt };
}

/** 한 경을 돈다 (방장이 둘째 경에 들거나 판이 끝날 때까지). 지나간 길목 종류를 돌려준다 */
function playAct(rig: Rig, limitMin = 25): string[] {
  const hr = rig.machines[0].coop.run;
  const kinds: string[] = [];
  let lastAt = -2;
  for (let i = 0; i < 60 * 60 * limitMin && hr.act === 1 && hr.phase !== 'ended'; i++) {
    rig.tick();
    if (hr.map.at !== lastAt && hr.phase !== 'map') {
      lastAt = hr.map.at;
      const n = hr.map.nodes[hr.map.at];
      if (n) kinds.push(n.kind);
    }
  }
  return kinds;
}

const avg = (sum: number, n: number): number => sum / Math.max(1, n);

describe('net-verify: 한 경 (지연 150ms · 흔들림 40ms)', () => {
  it('둘이서 우두머리까지: 복제본 · 타격 · 처치 훅 · 우두머리 · 줍기 · 단계 · 길목이 맞는다', () => {
    const { rig, wt } = watchedRig({
      players: 2,
      latencyMs: LAT,
      jitterMs: JIT,
      seed: 'verify-act',
      tune: tough,
      chooseNode: prefer(['shop', 'event', 'rest', 'chest', 'hunt', 'fight', 'boss']),
    });
    const [host, guest] = rig.machines;
    const hr = host.coop.run;
    const gr = guest.coop.run;
    const kinds = playAct(rig);
    expect(rig.until(() => gr.act === 2 && gr.phase === hr.phase && gr.phase !== 'offer' && gr.phase !== 'levelup', 60 * 30)).toBe(true);
    const credited = (guest.coop as CoopGuest).replica.stats.credited;
    const hostKillsGuest = host.kills.filter((k) => k.slot === 1).length;
    const guestSawGuestKills = guest.kills.filter((k) => k.slot === 1).length;
    const gp = gr.world.bySlot[1] as SimPlayer;
    console.log(
      `[verify] 둘이서 한 경 ${(rig.ticks / 3600).toFixed(1)}분 · 길목 ${kinds.join(',')} · 단계 ${hr.level}/${gr.level}\n` +
        `  복제본 오차: 방장의 지금 ${avg(wt.errNow, wt.samples).toFixed(1)} · 보여 주는 때 ${avg(wt.errAt, wt.samples).toFixed(2)} (표본 ${wt.samples})\n` +
        `  손님 처치: 방장 장부 ${hostKillsGuest} · 손님 훅 ${guestSawGuestKills} · 손님 onKill ${gp.kills} · 줍기: 방장 ${wt.goneTo[0]} · 손님 몫 ${wt.goneTo[1]} · 손님에게 닿음 ${credited}\n` +
        `  미리 본 쓰러짐: 감춤 ${(guest.coop as CoopGuest).replica.stats.hidden} · 되살림 ${(guest.coop as CoopGuest).replica.stats.restored}\n` +
        `  우두머리: 단계 방장 ${wt.bossPhaseHost} 손님 ${wt.bossPhaseGuest} · 손님 외침 ${wt.bossBarkGuest}틱 · 막대 되오름 ${wt.bossUps}/${wt.bossTicks} · 되돌아옴 ${wt.bossBack} · 3% 넘게 벌어짐 최장 ${wt.bossDrift}틱 · 소품 ${wt.propsHost} · 엽전 ${hr.world.bySlot[0]!.coins}/${gp.coins}`,
    );
    expect(kinds).toEqual(expect.arrayContaining(['shop', 'event', 'rest', 'boss']));
    expect(wt.samples).toBeGreaterThan(10_000);
    // 손님은 방장의 싸움을 (지연 + 100ms) 늦게 본다: 보여 주는 때의 방장 자리와는 거의 같다
    expect(avg(wt.errAt, wt.samples)).toBeLessThan(5);
    expect(avg(wt.errNow, wt.samples)).toBeLessThan(40);
    expect(wt.mismatched).toBe(0);
    // 손님의 처치는 방장 장부에 오르고, 손님 기기에서 같은 수만큼 처치 훅이 돈다
    expect(hostKillsGuest).toBeGreaterThan(20);
    expect(guestSawGuestKills).toBe(hostKillsGuest);
    expect(gp.kills).toBe(hostKillsGuest);
    // 방장이 손님 몫으로 올린 줍기는 빠짐없이 손님에게 닿는다 (싸움이 끝나는 틱의 것까지)
    expect(credited).toBe(wt.goneTo[1]);
    // 우두머리: 단계가 바뀌는 것 · 외침이 손님에게 보이고, 막대는 되오르지 않는다
    expect(wt.bossTicks).toBeGreaterThan(0);
    expect(wt.bossPhaseHost).toBeGreaterThan(0);
    expect(wt.bossPhaseGuest).toBe(wt.bossPhaseHost);
    expect(wt.bossBarkGuest).toBeGreaterThan(0);
    // 막대는 방장 체력보다 높이 오르지 않고, 방장 체력에서 3% 넘게 벗어난 채 0.5초를 넘기지 않는다
    expect(wt.bossUps).toBe(0);
    expect(wt.bossDrift).toBeLessThanOrEqual(30);
    expect(gr.level).toBe(hr.level);
    // 미리 본 쓰러짐은 방장의 확인을 기다린다: 지연 150ms 에서도 되살렸다가 다시 쓰러뜨리는 일이 드물다
    const rep = (guest.coop as CoopGuest).replica.stats;
    expect(rep.hidden).toBeGreaterThan(20);
    expect(rep.restored / rep.hidden).toBeLessThan(0.1);
  });

  it('넷이서 우두머리까지: 기기마다 같은 길목, 제 처치는 제 기기의 훅으로', () => {
    const { rig, wt } = watchedRig({ players: 4, latencyMs: LAT, jitterMs: JIT, seed: 'verify-four', tune: tough });
    const hr = rig.machines[0].coop.run;
    const kinds = playAct(rig, 30);
    const done = rig.until(() => rig.machines.every((m) => m.coop.run.act === 2 && m.coop.run.phase === hr.phase), 60 * 30);
    const per = rig.machines.map((m) => {
      const run = m.coop.run;
      const own = m.kills.filter((k) => k.slot === m.slot).length;
      const onHost = rig.machines[0].kills.filter((k) => k.slot === m.slot).length;
      return `${m.slot}: ${run.phase} 경${run.act} 단계${run.level} 처치(제 훅 ${own} / 방장 장부 ${onHost} / onKill ${run.world.bySlot[m.slot]!.kills})`;
    });
    console.log(`[verify] 넷이서 ${(rig.ticks / 3600).toFixed(1)}분 · 길목 ${kinds.join(',')} · 오차 ${avg(wt.errAt, wt.samples).toFixed(2)} · 막대 되오름 ${wt.bossUps} · 되돌아옴 ${wt.bossBack} · 벌어짐 최장 ${wt.bossDrift}틱\n  ${per.join('\n  ')}`);
    expect(done).toBe(true);
    expect(kinds).toContain('boss');
    expect(wt.mismatched).toBe(0);
    for (const m of rig.machines) {
      const run = m.coop.run;
      expect(run.level).toBe(hr.level);
      const onHost = rig.machines[0].kills.filter((k) => k.slot === m.slot).length;
      expect(m.kills.filter((k) => k.slot === m.slot).length).toBe(onHost);
      expect(run.world.bySlot[m.slot]!.kills).toBe(onHost);
    }
    expect(wt.bossUps).toBe(0);
    expect(wt.bossDrift).toBeLessThanOrEqual(30);
  });
});

describe('net-verify: 고르기의 시한 (지연 150ms)', () => {
  it('손님이 손을 놓으면 단계 올림 · 보상 · 장터 · 사건 · 쉼터마다 20초 뒤 첫 것으로 마치고 모두 넘어간다', () => {
    let afk = false;
    const rig = makeRig({
      players: 2,
      latencyMs: LAT,
      jitterMs: JIT,
      seed: 'verify-afk',
      tune: tough,
      afk: (m) => afk && m.slot === 1,
      chooseNode: prefer(['shop', 'event', 'rest', 'fight', 'hunt', 'chest', 'boss']),
    });
    const [host, guest] = rig.machines;
    const hr = host.coop.run;
    const gr = guest.coop.run;
    afk = true;
    const waits = new Map<string, number[]>();
    const note = (k: string, ms: number): void => {
      const list = waits.get(k) ?? [];
      list.push(ms);
      waits.set(k, list);
    };
    let round = -1;
    let kind = '';
    let start = 0;
    let guestBehind = 0;
    let worstBehind = 0;
    for (let i = 0; i < 60 * 60 * 14 && hr.act === 1 && hr.phase !== 'ended'; i++) {
      rig.tick();
      const choosing = hr.phase === 'levelup' || hr.phase === 'offer';
      if (choosing && hr.offerRound !== round) {
        if (kind !== '') note(kind, rig.scheduler.now() - start);
        round = hr.offerRound;
        start = rig.scheduler.now();
        kind = hr.phase === 'levelup' ? 'levelup' : (gr.offer?.kind ?? hr.offer?.kind ?? 'offer');
      } else if (!choosing && kind !== '') {
        note(kind, rig.scheduler.now() - start);
        kind = '';
      }
      // 손님은 방장보다 오래 뒤처지지 않는다 (지연만큼)
      guestBehind = hr.phase === 'combat' && gr.phase !== 'combat' ? guestBehind + 1 : 0;
      worstBehind = Math.max(worstBehind, guestBehind);
      if (['levelup', 'reward', 'shop', 'event', 'rest'].every((k) => (waits.get(k)?.length ?? 0) > 0)) break;
    }
    const line = [...waits].map(([k, v]) => `${k} ${v.map((ms) => (ms / 1000).toFixed(1)).join('/')}초`).join(' · ');
    console.log(`[verify] 손을 놓은 손님을 기다린 시간: ${line} · 손님이 싸움에 늦게 든 가장 긴 때 ${worstBehind}틱`);
    expect([...waits.keys()]).toEqual(expect.arrayContaining(['levelup', 'reward', 'shop', 'event', 'rest']));
    expect(worstBehind).toBeLessThan(60);
    for (const [k, v] of waits) {
      // 'offer': 아무도 고를 것이 없는 판 (곧장 넘어간다)
      if (k === 'offer') continue;
      for (const ms of v) {
        expect(ms).toBeGreaterThanOrEqual(ROUND_TIMEOUT_MS - 1000);
        expect(ms).toBeLessThan(ROUND_TIMEOUT_MS + 1500);
      }
    }
  });

  it('방장이 지도에서 손을 놓아도 20초 뒤 손님이 바란 길목(없으면 첫 길목)으로 간다', () => {
    let afk = false;
    const rig = makeRig({ players: 2, latencyMs: LAT, jitterMs: JIT, seed: 'verify-map', tune: tough, afk: (m) => afk && m.slot === 0 && m.coop.run.phase === 'map' });
    const [host, guest] = rig.machines;
    const hr = host.coop.run;
    const gr = guest.coop.run;
    expect(rig.until(() => hr.phase === 'combat' && gr.phase === 'combat', 60 * 20)).toBe(true);
    afk = true;
    expect(rig.until(() => hr.phase === 'map' && gr.phase === 'map', 60 * 240)).toBe(true);
    const t0 = rig.scheduler.now();
    // 손님이 바라는 길목을 찍는다
    const here = hr.map.nodes[hr.map.at]!;
    const wished = here.next[here.next.length - 1]!;
    expect(gr.pickNode(wished)).toBe(false);
    expect(rig.until(() => hr.phase !== 'map', 60 * 30)).toBe(true);
    const waited = rig.scheduler.now() - t0;
    console.log(`[verify] 지도에서 손을 놓은 방장: ${(waited / 1000).toFixed(1)}초 뒤 길목 ${hr.map.at} (바람 ${wished})`);
    expect(waited).toBeGreaterThanOrEqual(ROUND_TIMEOUT_MS - 1000);
    expect(waited).toBeLessThan(ROUND_TIMEOUT_MS + 2000);
    expect(hr.map.at).toBe(wished);
    expect(rig.until(() => gr.map.at === wished && gr.phase !== 'map', 60 * 5)).toBe(true);
  });
});

describe('net-verify: 나감 (지연 150ms)', () => {
  it('싸움 도중 방장이 나가면 손님 셋이 저마다 제 구성으로 이 길목의 처음부터 혼자 간다', () => {
    const rig = makeRig({ players: 4, latencyMs: LAT, jitterMs: JIT, seed: 'verify-leave4', tune: tough });
    const [host, ...guests] = rig.machines;
    expect(rig.until(() => rig.machines.every((m) => m.coop.run.phase === 'combat'), 60 * 20)).toBe(true);
    rig.until(() => false, 60 * 8);
    expect(rig.until(() => rig.machines.every((m) => m.coop.run.phase === 'combat'), 60 * 60)).toBe(true);
    const before = guests.map((g) => {
      const r = g.coop.run;
      const p = r.world.bySlot[g.slot]!;
      return { node: r.map.at, char: p.charId, weapon: p.weapon.defId, cards: p.cards.length, skills: p.skills.length, level: r.level, coins: p.coins };
    });
    host.coop.close();
    expect(rig.until(() => guests.every((g) => g.solo !== null), 60 * 2)).toBe(true);
    guests.forEach((g, i) => {
      const s = g.solo!;
      const p = s.world.players[0]!;
      expect(s.config.players.length).toBe(1);
      expect(s.phase).toBe('combat');
      expect(s.map.at).toBe(before[i].node);
      expect({ char: p.charId, weapon: p.weapon.defId, cards: p.cards.length, skills: p.skills.length, level: s.level, coins: p.coins }).toEqual({
        char: before[i].char,
        weapon: before[i].weapon,
        cards: before[i].cards,
        skills: before[i].skills,
        level: before[i].level,
        coins: before[i].coins,
      });
    });
    const t0 = guests.map((g) => g.solo!.world.tick);
    rig.until(() => false, 60 * 3);
    guests.forEach((g, i) => expect(g.solo!.world.tick).toBeGreaterThan(t0[i]));
  });

  it('고르는 도중 방장이 나가면 손님은 첫 것으로 마치고 이 길목부터 혼자 간다', () => {
    let afk = false;
    const rig = makeRig({ players: 2, latencyMs: LAT, jitterMs: JIT, seed: 'verify-leave-offer', tune: tough, afk: (m) => afk && m.slot === 1 });
    const [host, guest] = rig.machines;
    const gr = guest.coop.run;
    expect(rig.until(() => gr.phase === 'combat', 60 * 20)).toBe(true);
    afk = true;
    expect(rig.until(() => gr.phase === 'levelup' && gr.offer !== null, 60 * 240)).toBe(true);
    const level = gr.level;
    const owned = gr.world.bySlot[1]!.cards.length + gr.world.bySlot[1]!.skills.length;
    host.coop.close();
    expect(rig.until(() => guest.solo !== null, 60 * 2)).toBe(true);
    const s = guest.solo!;
    afk = false;
    expect(s.level).toBe(level);
    expect(s.world.players[0]!.cards.length + s.world.players[0]!.skills.length).toBeGreaterThanOrEqual(owned);
    expect(rig.until(() => s.phase === 'combat' && s.world.tick > 60, 60 * 30)).toBe(true);
  });

  it('손님이 나가면 다음 싸움의 닭 체력 배율이 남은 인원을 따른다', () => {
    const rig = makeRig({ players: 3, latencyMs: LAT, jitterMs: JIT, seed: 'verify-scale', tune: tough });
    const [host, g1, g2] = rig.machines;
    const hr = host.coop.run;
    expect(rig.until(() => hr.phase === 'combat', 60 * 20)).toBe(true);
    const mul3 = hr.world.hpMul;
    const seed3 = hr.world.spec!.seed;
    g2.coop.close();
    expect(rig.until(() => hr.world.players.length === 2 && g1.coop.run.world.players.length === 2, 60 * 2)).toBe(true);
    expect(rig.until(() => hr.phase === 'combat' && hr.world.spec!.seed !== seed3 && g1.coop.run.phase === 'combat', 60 * 300)).toBe(true);
    const mul2 = hr.world.hpMul;
    console.log(`[verify] 닭 체력 배율: 셋 ${mul3.toFixed(3)} → 둘 ${mul2.toFixed(3)}`);
    // 인원 몫: (1 + 0.55·2) → (1 + 0.55·1). 길목이 하나 나아가 5% 오르는 것을 빼도 줄어든다
    expect(mul2 / mul3).toBeLessThan(0.8);
    expect(g1.coop.run.world.hpMul).toBeCloseTo(mul2, 6);
  });
});

describe('net-verify: 쓰러짐 (넷이서, 지연 150ms)', () => {
  it('손님끼리 부축하고, 모두 쓰러지면 기기마다 제 결과를 받는다', () => {
    const rig = makeRig({ players: 4, latencyMs: LAT, jitterMs: JIT, seed: 'verify-down4' });
    const ms = rig.machines;
    expect(rig.until(() => ms.every((m) => m.coop.run.phase === 'combat'), 60 * 20)).toBe(true);
    rig.bots = false;
    const own = (m: Machine): SimPlayer => m.coop.run.world.bySlot[m.slot] as SimPlayer;
    const tick = (n: number, place?: () => void): void => {
      for (let i = 0; i < n; i++) {
        for (const m of ms) if (!own(m).downed) own(m).iframes = 1;
        place?.();
        rig.tick();
      }
    };
    tick(60 * 3);
    // 손님 1 이 쓰러지고, 손님 2 가 그 곁에 선다 (방장 · 손님 3 은 멀리)
    const a = own(ms[1]);
    a.iframes = 0;
    expect(hurtPlayer(ms[1].coop.run.world, a, 1e9, -1, null, a.x, a.y, null, true, 'strike')).toBe(true);
    expect(a.downed).toBe(true);
    const keepAway = (): void => {
      for (const k of [0, 3]) {
        const p = own(ms[k]);
        p.x = p.px = a.x + 500 * (k === 0 ? 1 : -1);
        p.y = p.py = a.y;
      }
    };
    tick(30, keepAway);
    for (const m of ms) expect(m.coop.run.world.bySlot[1]!.downed).toBe(true);
    tick(60 * 5, () => {
      keepAway();
      const b = own(ms[2]);
      if (a.downed) {
        b.x = b.px = a.x + 12;
        b.y = b.py = a.y;
      }
    });
    expect(a.downed).toBe(false);
    tick(30);
    for (const m of ms) expect(m.coop.run.world.bySlot[1]!.downed).toBe(false);
    // 이제 모두 쓰러뜨린다: 저마다 제 기기에서
    tick(60 * 3);
    for (const m of ms) {
      const p = own(m);
      p.iframes = 0;
      hurtPlayer(m.coop.run.world, p, 1e9, -1, null, p.x, p.y, null, true, 'strike');
      expect(p.downed || !p.alive).toBe(true);
    }
    for (let i = 0; i < 60 * 4 && ms.some((m) => m.coop.run.result === null); i++) rig.tick();
    for (const m of ms) {
      const r = m.coop.run.result;
      expect(r).not.toBeNull();
      expect(r!.won).toBe(false);
      expect(r!.build.charId).toBe(m.coop.run.config.players[m.slot].charId);
      expect(m.ended).toBe(true);
    }
  });
});

describe('net-verify: 알 · 소품', () => {
  it('방장이 낳은 알이 손님에게 보이고, 손님이 깨뜨린 알은 방장에서도 깨진다 (처치로 세지 않는다)', () => {
    const rig = makeRig({ players: 2, latencyMs: LAT, jitterMs: JIT, seed: 'verify-egg', tune: tough });
    const [host, guest] = rig.machines;
    const hw = host.coop.run.world;
    const gw = guest.coop.run.world;
    expect(rig.until(() => host.coop.run.phase === 'combat' && guest.coop.run.phase === 'combat', 60 * 20)).toBe(true);
    // 소품의 번호가 기기마다 같다 (손님의 타격 보고가 같은 소품을 가리킨다)
    expect(gw.props.map((p) => `${p.id}:${p.def.id}`)).toEqual(hw.props.map((p) => `${p.id}:${p.def.id}`));
    rig.bots = false;
    const chick = Enemies.all().find((d) => d.hp < 40)!.id;
    const gp = gw.bySlot[1]!;
    const egg = layEgg(hw, null, chick, gp.x + 60, gp.y, 30);
    expect(egg).not.toBeNull();
    expect(rig.until(() => gw.enemyById.get(egg!.id)?.hatchId === chick, 60)).toBe(true);
    const killsBefore = guest.kills.length;
    for (let i = 0; i < 60 * 3 && !(hw.enemyById.get(egg!.id)?.dead ?? true); i++) {
      const ge = gw.enemyById.get(egg!.id);
      if (ge && !ge.dead) gw.outbox.hits.push({ enemyId: ge.id, damage: 1e6, element: 'phys', crit: false, kx: 0, ky: 0, statuses: null, slot: 1, source: { kind: 'weapon', id: gp.weapon.defId } });
      rig.tick();
    }
    expect(hw.enemyById.get(egg!.id)?.dead ?? true).toBe(true);
    expect(rig.until(() => gw.enemyById.get(egg!.id) === undefined || gw.enemyById.get(egg!.id)!.dead, 60)).toBe(true);
    const later = guest.kills.slice(killsBefore);
    expect(later.filter((k) => k.ev.egg !== true).length).toBe(0);
  });
});

describe('net-verify: 대역폭 (넷이서, 닭 300)', () => {
  it('손님 하나가 받는 양 · 편지 하나의 크기 · 1초의 편지 수가 중계의 한도 안', () => {
    const rig = makeRig({ players: 4, latencyMs: 60, jitterMs: 20, seed: 'verify-bw', tune: tough });
    const hw = rig.machines[0].coop.run.world;
    expect(rig.until(() => rig.machines.every((m) => m.coop.run.phase === 'combat'), 60 * 20)).toBe(true);
    const ids = Enemies.all()
      .filter((d) => d.hp < 200)
      .map((d) => d.id);
    (hw as unknown as { maxEnemies: number }).maxEnemies = Math.max(hw.maxEnemies, 420);
    let made = 0;
    for (let i = 0; made < 300 && i < 3000; i++) {
      const a = (i / 300) * Math.PI * 2;
      const e = spawnEnemy(hw, ids[i % ids.length]!, Math.cos(a) * (220 + (i % 7) * 30), Math.sin(a) * (180 + (i % 5) * 25));
      if (e !== null) made++;
    }
    let biggest = 0;
    const room = rig.room;
    const deliver = room.deliver.bind(room);
    (room as unknown as { deliver: typeof deliver }).deliver = (from, data, to) => {
      if (typeof data !== 'string') biggest = Math.max(biggest, data.byteLength);
      deliver(from, data, to);
    };
    const hostId = rig.machines[0].transport.selfId;
    const got0 = rig.machines.map((m) => room.received.get(m.transport.selfId) ?? 0);
    const msgs0 = rig.machines.map((m) => room.messages.get(m.transport.selfId) ?? 0);
    const t0 = rig.ticks;
    let alive = 0;
    let replicas = 0;
    rig.bots = false;
    for (let i = 0; i < 60 * 10; i++) {
      for (const m of rig.machines) m.coop.run.world.bySlot[m.slot]!.iframes = 1;
      rig.tick();
      alive = Math.max(alive, hw.enemies.filter((e) => !e.dead).length);
      replicas = Math.max(replicas, rig.machines[3].coop.run.world.enemies.filter((e) => !e.dead).length);
    }
    const sec = ((rig.ticks - t0) * TICK_MS) / 1000;
    const per = rig.machines.slice(1).map((m, i) => ((room.received.get(m.transport.selfId) ?? 0) - got0[i + 1]) / sec / 1024);
    // 중계가 세는 것: 보낸 이가 1초에 보낸 편지 수 (모두에게 보낸 것도 한 통). 가짜 방은 받는 이마다 세므로 나눈다
    const sentPerSec = rig.machines.map((m, i) => ((room.messages.get(m.transport.selfId) ?? 0) - msgs0[i]) / 3 / sec);
    console.log(
      `[verify] 닭 ${alive} (손님 복제본 ${replicas}) · 손님마다 받음 ${per.map((v) => v.toFixed(1)).join(' / ')} KB/s · ` +
        `보낸 편지 ${sentPerSec.map((v) => v.toFixed(0)).join(' / ')}통/s · 가장 큰 편지 ${biggest}B · 방장 ${hostId}`,
    );
    expect(alive).toBeGreaterThanOrEqual(300);
    expect(replicas).toBeGreaterThanOrEqual(alive - 10);
    for (const v of per) expect(v).toBeLessThan(96);
    expect(biggest).toBeLessThan(64 * 1024);
    for (const v of sentPerSec) expect(v).toBeLessThan(110);
  });
});

describe('net-verify: 깨진 편지', () => {
  it('판이 다른 · 잘린 · 엉뚱한 편지를 받아도 판이 무너지지 않는다', () => {
    const rig = makeRig({ players: 2, latencyMs: 20, seed: 'verify-garbage' });
    const [host, guest] = rig.machines;
    expect(rig.until(() => host.coop.run.phase === 'combat' && guest.coop.run.phase === 'combat', 60 * 20)).toBe(true);
    const good = new Uint8Array(encodeFrame({ kind: KIND_HOST, tick: 5, fight: 1, snap: [] }));
    const wrongVersion = good.slice(0);
    wrongVersion[0] = PROTOCOL_VERSION + 1;
    const ping = new Uint8Array(encodePing({ kind: KIND_PING, id: 1, sent: 0 }));
    const junk: Array<ArrayBuffer | string> = [
      new ArrayBuffer(0),
      new Uint8Array([PROTOCOL_VERSION]).buffer,
      wrongVersion.buffer,
      good.slice(0, 7).buffer,
      ping.slice(0, 3).buffer,
      new Uint8Array(Array.from({ length: 300 }, (_, i) => (i * 37) & 0xff)).buffer,
      '',
      '{',
      'null',
      '{"v":1,"t":"flow","f":{"t":"node","id":99999}}',
      '{"v":1,"t":"flow","f":{"t":"step","level":1e9,"cleared":false}}',
      '{"v":1,"t":"flow","f":{"t":"go","n":"x"}}',
      '{"v":1,"t":"flow","f":null}',
      '{"v":1,"t":"force"}',
      encodeControl({ t: 'force', n: -1 }),
    ];
    const level = guest.coop.run.level;
    for (const d of junk) {
      guest.transport.send(d);
      host.transport.send(d);
    }
    rig.until(() => false, 60 * 3);
    expect(host.coop.run.phase).not.toBe('ended');
    expect(guest.coop.run.phase).not.toBe('ended');
    // 엉뚱한 단계(1e9)는 받지 않는다
    expect(guest.coop.run.level).toBeLessThan(level + 5);
    expect(rig.until(() => host.coop.run.phase === 'combat' && guest.coop.run.phase === 'combat', 60 * 60)).toBe(true);
  });
});

// ── 대기실 ──────────────────────────────────────────────────────────────────

function lobbyRoom(): { sched: ManualScheduler; room: LoopbackRoom; flush: () => void } {
  const sched = new ManualScheduler();
  const r = new LoopbackRoom({ latencyMs: 30, scheduler: sched });
  return { sched, room: r, flush: () => sched.advance(90) };
}

function fakeBuild(tag: number) {
  return (o: { charId: string; weaponId?: string | null; depth: number; whims: string[]; mode: RunConfig['mode']; name: string }): RunConfig => ({
    seed: `seed-${tag}`,
    mode: o.mode,
    depth: o.depth,
    whims: o.whims,
    players: [{ slot: 0, name: o.name, charId: o.charId, local: true, ...(o.weaponId ? { weaponId: o.weaponId } : {}) }],
    metaMods: [[{ stat: 'maxHp', add: tag * 10 }]],
    perks: [[`perk-${tag}`]],
    unlocked: [],
  });
}

function lobbyAt(t: LoopbackTransport, sched: ManualScheduler, tag: number, charId: string): Lobby {
  return createLobby(t, { name: `이름${tag}`, charId, build: fakeBuild(tag), later: (ms, fn) => sched.at(sched.now() + ms, fn) });
}

describe('net-verify: 대기실', () => {
  it('판을 여는 사이 손님 하나가 나가 대기실로 돌아오면, 남은 손님은 다음 출발에 제 몫을 다시 보낸다', () => {
    const { sched, room: r, flush } = lobbyRoom();
    const chars = freeChars();
    const ht = r.connect();
    const host = lobbyAt(ht, sched, 0, chars[0]);
    const g1t = r.connect();
    const g2t = r.connect();
    flush();
    const g1 = lobbyAt(g1t, sched, 1, chars[1 % chars.length]);
    const g2 = lobbyAt(g2t, sched, 2, chars[2 % chars.length]);
    flush();
    g1.setReady(true);
    g2.setReady(true);
    flush();
    const begins: NetBegin[] = [];
    host.onBegin = (b) => begins.push(b);
    g1.onBegin = (b) => begins.push(b);
    expect(host.start()).toBe(true);
    // 몫이 닿기 전에 손님 2 가 떠난다
    g2.leave();
    flush();
    expect(host.state.value.phase).toBe('lobby');
    // 남은 손님도 대기실로 돌아와 있어야 한다 (규칙을 바꾸고 채비를 다시 할 수 있게)
    expect(g1.state.value.phase).toBe('lobby');
    expect(host.state.value.canStart).toBe(true);
    expect(host.start()).toBe(true);
    flush();
    // 몫을 기다리는 시간(5초)을 다 쓰지 않고, 손님 1 의 몫으로 연다
    expect(begins.length).toBe(2);
    expect(begins[0].config.metaMods.map((m) => m[0]?.add)).toEqual([0, 10]);
    expect(begins[0].config.perks).toEqual([['perk-0'], ['perk-1']]);
    // 처음 출발의 타이머가 뒤늦게 울려도 판을 두 번 열지 않는다
    sched.advance(KIT_WAIT_MS * 2);
    expect(begins.length).toBe(2);
  });

  it('꼴이 어긋난 몫 · 인사는 받지 않아 모든 기기가 판을 연다', () => {
    const { sched, room: r, flush } = lobbyRoom();
    const chars = freeChars();
    const ht = r.connect();
    const host = lobbyAt(ht, sched, 0, chars[0]);
    const gt = r.connect();
    flush();
    // 손님 기기가 깨진 몫을 보낸다 (metaMods 가 목록이 아니다)
    const g = createLobby(gt, {
      name: '깨진',
      charId: chars[0],
      build: () => ({ ...fakeBuild(1)({ charId: chars[0], depth: 0, whims: [], mode: 'story', name: 'x' }), metaMods: ['oops' as never] }),
      later: (ms, fn) => sched.at(sched.now() + ms, fn),
    });
    flush();
    gt.send(JSON.stringify({ v: PROTOCOL_VERSION, t: 'hello', name: { evil: true }, charId: 7, weaponId: [] }), ht.selfId);
    g.setReady(true);
    flush();
    expect(host.state.value.players.length).toBe(2);
    const begins: NetBegin[] = [];
    host.onBegin = (b) => begins.push(b);
    g.onBegin = (b) => begins.push(b);
    expect(host.start()).toBe(true);
    flush();
    sched.advance(KIT_WAIT_MS);
    flush();
    expect(begins.length).toBe(2);
    // 깨진 몫 대신 빈 몫으로 들었다: 판을 세울 수 있다
    for (const b of begins) expect(() => RunClass.create(b.config)).not.toThrow();
  });
});

// ── 중계 ────────────────────────────────────────────────────────────────────

describe('net-verify: 중계', () => {
  const Impl = WebSocket as unknown as new (url: string) => globalThis.WebSocket;
  let relay: Relay | null = null;
  afterEach(async () => {
    await relay?.close();
    relay = null;
  });
  const boot = async (o: RelayOptions = {}): Promise<string> => {
    relay = await startRelay({ port: 0, host: '127.0.0.1', ...o });
    return `ws://127.0.0.1:${relay.port}/relay`;
  };
  const wait = async (cond: () => boolean, ms = 2000): Promise<void> => {
    const end = Date.now() + ms;
    while (!cond()) {
      if (Date.now() > end) throw new Error('기다리다 지쳤다');
      await new Promise((r) => setTimeout(r, 5));
    }
  };
  const raw = async (url: string): Promise<{ ws: WebSocket; got: string[] }> => {
    const ws = new WebSocket(url);
    const got: string[] = [];
    ws.on('message', (d, bin) => {
      if (!bin) got.push(String(d));
    });
    await new Promise<void>((ok, fail) => {
      ws.once('open', () => ok());
      ws.once('error', fail);
    });
    return { ws, got };
  };

  it('방에 들기 전의 쓰레기 바이트 · 글은 버리고, 그 뒤에도 방을 만들 수 있다', async () => {
    const url = await boot();
    const { ws, got } = await raw(url);
    ws.send(Buffer.from([0, 1, 2, 3, 255]));
    ws.send(Buffer.alloc(0));
    ws.send('h:hello');
    ws.send('no colon at all');
    ws.send('{not json');
    ws.send('{"op":42}');
    ws.send('{"op":"join"}');
    ws.send('{"op":"join","room":"AEIOU"}');
    ws.send('{"op":"join","room":12345}');
    ws.send('{"op":"create"}');
    await wait(() => got.some((m) => m.includes('"op":"room"')));
    expect(got.filter((m) => m.includes('"code":"bad"')).length).toBe(2);
    expect(got.filter((m) => m.includes('"code":"no-room"')).length).toBe(3);
    expect(relay!.stats().rooms).toBe(1);
    ws.close();
  });

  it('한도를 넘겨 끊긴 뒤 이미 도착한 편지로 방이 새로 생기지 않는다 (주인 없는 방이 남지 않는다)', async () => {
    const url = await boot({ maxRate: 5 });
    const { ws } = await raw(url);
    const closed = new Promise<void>((ok) => ws.once('close', () => ok()));
    // 한 번에 몰아 보낸다: 한도를 넘는 편지 뒤에 create 가 이어진다
    for (let i = 0; i < 6; i++) ws.send('x');
    ws.send('{"op":"create"}');
    ws.send('{"op":"create"}');
    await closed;
    await new Promise((r) => setTimeout(r, 50));
    expect(relay!.stats()).toEqual({ rooms: 0, peers: 0 });
  });

  it('가득 찬 방 · 없는 번호 · 소문자 번호 · 붙임표 번호', async () => {
    const url = await boot();
    const host = await connectRelay(url, { room: 'create', WebSocketImpl: Impl, timeoutMs: 2000 });
    const code = host.room;
    const lower = await connectRelay(url, { room: code.toLowerCase(), WebSocketImpl: Impl, timeoutMs: 2000 });
    const dash = await connectRelay(url, { room: `${code.slice(0, 2)}-${code.slice(2)}`, WebSocketImpl: Impl, timeoutMs: 2000 });
    const fourth = await connectRelay(url, { room: code, WebSocketImpl: Impl, timeoutMs: 2000 });
    await expect(connectRelay(url, { room: code, WebSocketImpl: Impl, timeoutMs: 2000 })).rejects.toMatchObject({ code: 'full' });
    await expect(connectRelay(url, { room: 'BCDFG', WebSocketImpl: Impl, timeoutMs: 2000 })).rejects.toMatchObject({ code: 'no-room' });
    for (const t of [host, lower, dash, fourth]) t.close();
  });

  it('중계가 없으면 5초 안에 unreachable 또는 timeout', async () => {
    const t0 = Date.now();
    await expect(connectRelay('ws://127.0.0.1:9/relay', { room: 'create', WebSocketImpl: Impl, timeoutMs: 5000 })).rejects.toBeInstanceOf(RelayFailure);
    expect(Date.now() - t0).toBeLessThan(5500);
  });
});
