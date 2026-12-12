/**
 * 함께하기 전체: 가짜 방에서 방장과 손님이 같은 판을 돈다 (봇 둘, 한쪽 지연 80ms).
 */
import { describe, expect, it } from 'vitest';
import { CoopGuest } from '@/net/coop';
import { hurtPlayer } from '@/sim/damage';
import type { SimPlayer } from '@/sim/internal';
import { makeRig, TICK_MS } from './rig';

describe('둘이서 (지연 80ms)', () => {
  it('첫 싸움: 복제본이 따라가고, 손님의 타격 · 처치 · 줍기가 방장에 닿고, 단계 올림과 싸움의 끝을 함께 겪는다', () => {
    const rig = makeRig({ players: 2, latencyMs: 80, jitterMs: 10, seed: 'coop-two' });
    const [host, guest] = rig.machines;
    const hr = host.coop.run;
    const gr = guest.coop.run;
    const replica = (guest.coop as CoopGuest).replica;

    // 판을 여는 고르기를 함께 마치고 방장이 길목을 고르면, 손님도 그 길목의 싸움에 든다
    expect(rig.until(() => hr.phase === 'combat' && gr.phase === 'combat', 60 * 10)).toBe(true);
    expect(gr.map.at).toBe(hr.map.at);
    expect(gr.world.spec!.seed).toBe(hr.world.spec!.seed);

    let samples = 0;
    let errSum = 0;
    let replicasSeen = 0;
    let pickupsSeen = 0;
    let levelupBoth = false;
    let hostPausedAlone = 0;
    const guestPlayer = gr.world.bySlot[1]!;
    for (let i = 0; i < 60 * 240 && !(hr.phase !== 'combat' && hr.phase !== 'levelup' && gr.phase !== 'combat' && gr.phase !== 'levelup'); i++) {
      rig.tick();
      if (hr.phase === 'combat' && gr.phase === 'combat') {
        for (const e of gr.world.enemies) {
          if (e.dead) continue;
          const h = hr.world.enemyById.get(e.id);
          if (h === undefined || h.dead) continue;
          errSum += Math.hypot(h.x - e.x, h.y - e.y);
          samples++;
        }
        replicasSeen = Math.max(replicasSeen, gr.world.enemies.length);
        pickupsSeen = Math.max(pickupsSeen, gr.world.pickups.length);
      }
      if (hr.phase === 'levelup' && gr.phase === 'levelup') levelupBoth = true;
      if (hr.phase === 'levelup' && gr.phase === 'combat') hostPausedAlone++;
    }
    const avg = errSum / Math.max(1, samples);
    const guestKills = host.kills.filter((k) => k.slot === 1).length;
    console.log(
      `[net] 둘이서 첫 싸움 ${(rig.ticks / 60).toFixed(1)}초 · 복제본 오차 평균 ${avg.toFixed(1)} (표본 ${samples}) · ` +
        `손님 처치 ${guestKills} / 손님 onKill ${guestPlayer.kills} · 동전 ${guestPlayer.coins} · 단계 ${hr.level}/${gr.level}`,
    );
    expect(replicasSeen).toBeGreaterThan(0);
    expect(samples).toBeGreaterThan(100);
    expect(avg).toBeLessThan(40);
    // 손님이 맞힌 것이 방장의 닭을 쓰러뜨리고, 그 처치가 손님 기기에서 onKill 로 돈다
    expect(guestKills).toBeGreaterThan(0);
    expect(guestPlayer.kills).toBe(guestKills);
    // 방장이 떨어뜨린 것이 손님에게 보이고, 손님이 주운 것이 방장의 장부에 오른다
    expect(pickupsSeen).toBeGreaterThan(0);
    expect(replica.stats.pickups).toBeGreaterThan(0);
    expect(replica.stats.credited).toBeGreaterThan(0);
    // 단계 올림은 둘 다 멈춘다 (방장만 멈춘 채로 오래 있지 않는다: 지연만큼)
    expect(levelupBoth).toBe(true);
    expect(hostPausedAlone).toBeLessThan(30);
    expect(gr.level).toBe(hr.level);
    // 싸움이 끝나면 둘 다 끝난다
    expect(hr.phase === 'offer' || hr.phase === 'map').toBe(true);
    expect(gr.phase === 'offer' || gr.phase === 'map' || gr.phase === 'combat').toBe(true);
    expect(rig.until(() => gr.phase !== 'combat', 60)).toBe(true);
    // 다음 길목까지 함께 간다
    const depth = hr.depth;
    expect(rig.until(() => hr.depth > depth && gr.depth > depth && hr.phase === 'combat' && gr.phase === 'combat', 60 * 30)).toBe(true);
    expect(gr.map.at).toBe(hr.map.at);
  });

  it('방장이 나가면 손님은 이 길목의 처음부터 제 구성으로 혼자 이어 간다', () => {
    const rig = makeRig({ players: 2, latencyMs: 80, seed: 'coop-leave' });
    const [host, guest] = rig.machines;
    const hr = host.coop.run;
    const gr = guest.coop.run;
    expect(rig.until(() => hr.phase === 'combat' && gr.phase === 'combat', 60 * 10)).toBe(true);
    rig.until(() => false, 60 * 5);
    const node = gr.map.at;
    const me = gr.world.bySlot[1]!;
    const build = { weapon: me.weapon.defId, cards: me.cards.length, skills: me.skills.length, level: gr.level, char: me.charId };
    host.coop.close();
    expect(rig.until(() => guest.solo !== null, 60)).toBe(true);
    const solo = guest.solo!;
    expect(guest.handoff!.node).toBe(node);
    expect(solo.config.players.length).toBe(1);
    expect(solo.phase).toBe('combat');
    expect(solo.map.at).toBe(node);
    const p = solo.world.players[0];
    expect(p.local).toBe(true);
    expect({ weapon: p.weapon.defId, cards: p.cards.length, skills: p.skills.length, level: solo.level, char: p.charId }).toEqual(build);
    // 혼자서도 판이 간다
    const t0 = solo.world.tick;
    rig.until(() => false, 120);
    expect(solo.world.tick).toBeGreaterThan(t0);
  });

  it('손님이 나가면 그 밤손님이 사라지고, 방장은 그를 기다리지 않는다', () => {
    const rig = makeRig({ players: 3, latencyMs: 40, seed: 'coop-part' });
    const [host, , third] = rig.machines;
    const hr = host.coop.run;
    expect(rig.until(() => hr.phase === 'combat', 60 * 10)).toBe(true);
    third.coop.close();
    expect(rig.until(() => hr.world.bySlot[2] === undefined, 30)).toBe(true);
    expect(hr.world.players.length).toBe(2);
    expect(rig.machines[1].coop.run.world.bySlot[2]).toBeUndefined();
    // 남은 둘은 고르기를 넘어 다음 길목까지 간다
    const depth = hr.depth;
    expect(rig.until(() => hr.depth > depth && hr.phase === 'combat', 60 * 240)).toBe(true);
    expect(hr.waitingOn).toEqual([]);
  });
});

describe('쓰러짐 (지연 80ms)', () => {
  it('손님이 쓰러지면 방장이 곁에 서서 부축하고, 모두 쓰러지면 방장이 판을 접고 기기마다 제 결과를 받는다', () => {
    const rig = makeRig({ players: 2, latencyMs: 80, jitterMs: 10, seed: 'coop-down' });
    const [host, guest] = rig.machines;
    const hr = host.coop.run;
    const gr = guest.coop.run;
    expect(rig.until(() => hr.phase === 'combat' && gr.phase === 'combat', 60 * 10)).toBe(true);
    rig.bots = false;
    const me = hr.world.bySlot[0] as SimPlayer;
    const you = gr.world.bySlot[1] as SimPlayer;
    /** 방장의 밤손님은 다치지 않게 하고, at 이 있으면 그 자리에 세운다 */
    const step = (n: number, at?: () => { x: number; y: number } | null): void => {
      for (let i = 0; i < n; i++) {
        me.iframes = 1;
        const p = at?.();
        if (p) {
          me.x = me.px = p.x;
          me.y = me.py = p.y;
        }
        rig.tick();
      }
    };
    // 싸움 첫 숨(휴전)이 지나기를 기다려 손님을 쓰러뜨린다 (손님 기기가 제 밤손님의 주인이다)
    let downed = false;
    for (let i = 0; i < 60 * 5 && !downed; i++) {
      step(1);
      downed = hurtPlayer(gr.world, you, 1e9, -1, null, you.x, you.y, null, true, 'strike') && you.downed;
    }
    expect(downed).toBe(true);
    // 방장은 멀리 서 있다: 방장 쪽에도 쓰러짐이 보이고, 판은 이어진다
    step(30, () => ({ x: you.x + 400, y: you.y }));
    expect(hr.world.bySlot[1]!.downed).toBe(true);
    expect(hr.phase).toBe('combat');
    expect(you.revive).toBe(0);
    // 방장이 곁에 선다 → 손님 기기에서 부축이 차오르고(3초), 일어선 것이 방장에게 간다
    step(60 * 4, () => (you.downed ? { x: you.x + 10, y: you.y } : null));
    expect(you.downed).toBe(false);
    expect(you.hp).toBeGreaterThan(0);
    step(30);
    expect(hr.world.bySlot[1]!.downed).toBe(false);
    // 이제 둘 다 쓰러뜨린다: 손님 것은 손님 기기에서, 방장 것은 방장 기기에서
    step(60 * 3);
    expect(hurtPlayer(gr.world, you, 1e9, -1, null, you.x, you.y, null, true, 'strike')).toBe(true);
    expect(hurtPlayer(hr.world, me, 1e9, -1, null, me.x, me.y, null, true, 'strike')).toBe(true);
    // 손님은 스스로 판을 접지 않는다: 방장이 접고, 그 소식이 지연만큼 늦게 닿는다
    let hostEnd = -1;
    let guestEnd = -1;
    for (let i = 0; i < 60 * 3 && guestEnd < 0; i++) {
      rig.tick();
      if (hostEnd < 0 && hr.result !== null) hostEnd = rig.ticks;
      if (guestEnd < 0 && gr.result !== null) guestEnd = rig.ticks;
    }
    expect(hostEnd).toBeGreaterThan(0);
    expect(guestEnd - hostEnd).toBeGreaterThanOrEqual(Math.floor(80 / TICK_MS));
    expect(hr.result!.won).toBe(false);
    expect(gr.result!.won).toBe(false);
    // 기기마다 제 밤손님의 결과
    expect(hr.result!.build.charId).toBe(hr.config.players[0].charId);
    expect(gr.result!.build.charId).toBe(gr.config.players[1].charId);
    expect(gr.result!.level).toBe(hr.result!.level);
    expect(host.ended && guest.ended).toBe(true);
  });
});

describe('넷이서', () => {
  it('60초를 돌아도 막히지 않고, 손님마다 받는 양이 정해진 폭 안에 있다', () => {
    const rig = makeRig({ players: 4, latencyMs: 60, jitterMs: 20, seed: 'coop-soak' });
    const seconds = 60;
    rig.until(() => false, 60 * seconds);
    const sim = (rig.ticks * TICK_MS) / 1000;
    const lines: string[] = [];
    for (const m of rig.machines.slice(1)) {
      const got = rig.room.received.get(m.transport.selfId) ?? 0;
      const sent = rig.room.bytes.get(m.transport.selfId) ?? 0;
      lines.push(`손님${m.slot} 받음 ${(got / sim / 1024).toFixed(1)}KB/s 보냄 ${(sent / sim / 1024).toFixed(1)}KB/s`);
      expect(got / sim).toBeLessThan(96 * 1024);
      expect(m.coop.run.phase).not.toBe('ended');
    }
    const hostSent = rig.room.bytes.get(rig.machines[0].transport.selfId) ?? 0;
    const msgs = rig.room.messages.get(rig.machines[0].transport.selfId) ?? 0;
    console.log(`[net] 넷이서 ${sim.toFixed(0)}초 · 방장 보냄 ${(hostSent / sim / 1024).toFixed(1)}KB/s (${(msgs / 3 / sim).toFixed(0)}통/s/손님) · ${lines.join(' · ')}`);
    // 방장이 한 사람에게 보내는 편지는 1초에 SEND_RATE 를 넘지 않는다 (중계의 한도 120)
    expect(msgs / 3 / sim).toBeLessThan(110);
    expect(rig.machines[0].coop.run.depth + (rig.machines[0].coop.run.phase === 'combat' ? 1 : 0)).toBeGreaterThan(0);
  });
});
