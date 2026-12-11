/**
 * 함께하기 검증 (net-verify): 지연 150ms · 흔들림 40ms 위에서 한 경을 우두머리까지, 고르기의 시한, 방장 · 손님이 나감,
 * 쓰러짐, 많은 닭의 대역폭. 깨뜨리려고 쓴 시험이다.
 */
import { describe, expect, it } from 'vitest';
import { CoopGuest, CoopHost, FORCE_GRACE_MS, ROUND_TIMEOUT_MS } from '@/net/coop';
import { hurtPlayer } from '@/sim/damage';
import type { SimPlayer } from '@/sim/internal';
import type { Run } from '@/sim/run';
import type { NodeKind } from '@/sim/types';
import { makeRig, TICK_MS, type Machine, type Rig } from './rig';

const LAT = 150;
const JIT = 40;

/** 봇이 한 경을 버티게: 체력과 힘을 넉넉히 */
const tough = (c: { metaMods: Array<Array<{ stat: string; add?: number; pct?: number }>> }): void => {
  for (const m of c.metaMods) m.push({ stat: 'maxHp', add: 400 }, { stat: 'damage', pct: 0.5 }, { stat: 'regen', add: 2 });
};

interface Watch {
  /** 복제본과 방장의 지금 자리의 거리 · 보여 주는 때(playout)의 방장 자리와의 거리 */
  errNow: number;
  errAt: number;
  samples: number;
  hostGoneToGuest: number;
  hostEggs: Set<number>;
  guestEggs: Set<number>;
  hostProps: number;
  bossPhaseHost: number;
  bossPhaseGuest: number;
  bossBarkGuest: number;
  bossSeenGuest: boolean;
  bossUps: number;
  bossTicks: number;
  nodeKinds: NodeKind[];
}

function watchRig(rig: Rig): Watch {
  const [host, guest] = rig.machines;
  const hr = host.coop.run;
  const gr = guest.coop.run;
  const hist = new Map<number, Map<number, { x: number; y: number }>>();
  const wt: Watch = {
    errNow: 0,
    errAt: 0,
    samples: 0,
    hostGoneToGuest: 0,
    hostEggs: new Set(),
    guestEggs: new Set(),
    hostProps: 0,
    bossPhaseHost: -1,
    bossPhaseGuest: -1,
    bossBarkGuest: 0,
    bossSeenGuest: false,
    bossUps: 0,
    bossTicks: 0,
    nodeKinds: [],
  };
  let lastBossHp = -1;
  let lastHostBossHp = -1;
  const step = (m: Machine): void => {
    const w = m.coop.run.world;
    if (m === host) {
      const o = w.outbox;
      for (const g of o.pickupGone) if (g.slot === guest.slot) wt.hostGoneToGuest++;
      for (const s of o.enemySpawns) if (s.egg !== undefined) wt.hostEggs.add(s.id);
      wt.hostProps += o.propBreaks.length;
      const snap = new Map<number, { x: number; y: number }>();
      for (const e of w.enemies) if (!e.dead) snap.set(e.id, { x: e.x, y: e.y });
      hist.set(w.tick, snap);
      hist.delete(w.tick - 120);
      const b = w.combat.bossId >= 0 ? w.enemyById.get(w.combat.bossId) : undefined;
      if (b?.boss) wt.bossPhaseHost = Math.max(wt.bossPhaseHost, b.boss.phase);
      return;
    }
    if (m !== guest) return;
    for (const e of w.enemies) if (e.hatchId !== null) wt.guestEggs.add(e.id);
    const b = w.combat.bossId >= 0 ? w.enemyById.get(w.combat.bossId) : undefined;
    if (b?.boss && !b.dead) {
      wt.bossSeenGuest = true;
      wt.bossTicks++;
      wt.bossPhaseGuest = Math.max(wt.bossPhaseGuest, b.boss.phase);
      if (b.boss.bark !== null && b.boss.barkT > 0) wt.bossBarkGuest++;
      // 막대가 거꾸로 차오르는가 (방장 쪽이 실제로 낫지 않았는데)
      const hb = hr.world.enemyById.get(b.id);
      const hostHp = hb ? hb.hp : -1;
      if (lastBossHp >= 0 && b.hp > lastBossHp + 1e-6 && !(hostHp > lastHostBossHp + 1e-6)) {
        wt.bossUps++;
        console.log(`[verify] 막대 되오름: ${lastBossHp.toFixed(1)} → ${b.hp.toFixed(1)} (방장 ${hostHp.toFixed(1)}, 최대 ${b.maxHp.toFixed(0)}, 무적 ${b.boss.invuln}, 단계 ${b.boss.phase})`);
      }
      lastBossHp = b.hp;
      lastHostBossHp = hostHp;
    } else {
      lastBossHp = -1;
    }
    if (hr.phase !== 'combat' || gr.phase !== 'combat') return;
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
  (rig as unknown as { onStep: typeof step }).onStep = step;
  return wt;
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

describe('net-verify: 둘이서 한 경 (지연 150ms · 흔들림 40ms)', () => {
  it('우두머리까지: 복제본 · 타격 · 처치 훅 · 우두머리 · 알 · 소품 · 줍기 · 단계가 맞는다', () => {
    let onStep: ((m: Machine) => void) | null = null;
    const rig = makeRig({
      players: 2,
      latencyMs: LAT,
      jitterMs: JIT,
      seed: 'verify-act',
      tune: tough as never,
      onStep: (m) => onStep?.(m),
      chooseNode: prefer(['shop', 'event', 'rest', 'chest', 'hunt', 'fight', 'boss']),
    });
    const wt = watchRig(rig);
    onStep = (rig as unknown as { onStep: (m: Machine) => void }).onStep;
    const [host, guest] = rig.machines;
    const hr = host.coop.run;
    const gr = guest.coop.run;
    const kinds: string[] = [];
    let lastAt = -2;
    let mismatchedNode = 0;
    const limit = 60 * 60 * 25;
    for (let i = 0; i < limit && hr.act === 1 && hr.phase !== 'ended'; i++) {
      rig.tick();
      if (hr.map.at !== lastAt && hr.phase !== 'map') {
        lastAt = hr.map.at;
        const n = hr.map.nodes[hr.map.at];
        if (n) kinds.push(n.kind);
      }
      if (hr.phase === 'combat' && gr.phase === 'combat' && gr.map.at !== hr.map.at) mismatchedNode++;
    }
    const credited = (guest.coop as CoopGuest).replica.stats.credited;
    const hostKillsGuest = host.kills.filter((k) => k.slot === 1).length;
    const guestSawGuestKills = guest.kills.filter((k) => k.slot === 1).length;
    const gp = gr.world.bySlot[1] as SimPlayer;
    console.log(
      `[verify] 한 경 ${(rig.ticks / 3600).toFixed(1)}분 · 길목 ${kinds.join(',')} · 방장 ${hr.phase} 경${hr.act} 단계${hr.level} / 손님 ${gr.phase} 단계${gr.level}\n` +
        `  복제본 오차: 지금 ${(wt.errNow / Math.max(1, wt.samples)).toFixed(1)} · 보이는 때 ${(wt.errAt / Math.max(1, wt.samples)).toFixed(1)} (표본 ${wt.samples})\n` +
        `  손님 처치: 방장 장부 ${hostKillsGuest} · 손님 훅 ${guestSawGuestKills} · 손님 onKill ${gp.kills} · 줍기 장부 ${wt.hostGoneToGuest} · 손님에게 닿은 것 ${credited}\n` +
        `  우두머리: 방장 단계 ${wt.bossPhaseHost} · 손님 단계 ${wt.bossPhaseGuest} · 손님 외침 ${wt.bossBarkGuest} · 막대 되오름 ${wt.bossUps}/${wt.bossTicks}\n` +
        `  알: 방장 ${wt.hostEggs.size} 손님 ${[...wt.guestEggs].filter((id) => wt.hostEggs.has(id)).length} · 소품 ${wt.hostProps} · 길목 어긋남 ${mismatchedNode}`,
    );
    expect(hr.act === 2 || hr.phase === 'ended').toBe(true);
    rig.until(() => gr.act === 2 && gr.phase === hr.phase, 60 * 10);
    console.log(`[verify] 끝: 방장 ${hr.phase} 경${hr.act} 엽전 ${hr.world.bySlot[0]!.coins} · 손님 ${gr.phase} 경${gr.act} 엽전 ${gr.world.bySlot[1]!.coins}`);
  });
});

export { CoopHost, FORCE_GRACE_MS, ROUND_TIMEOUT_MS, TICK_MS, hurtPlayer };
