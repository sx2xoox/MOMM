/**
 * 판 세션을 브라우저 없이 돌린다. 덧판이 하듯 신호만 읽고 session 의 메서드만 부른다.
 * 무엇을 보나: 국면마다 신호가 맞게 서는가 · 길목마다 이어하기가 남는가 · 우두머리 쪽지가 세계를 세우는가 ·
 * 판이 끝나면 굴에 결과가 들어가는가 · 다시 하기·굴로 가기 뒤 남는 것이 없는가 · 던지면 고장 쪽지가 뜨는가.
 */
import '@/content';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { screen } from '@/game/bridge';
import { FixedLoop } from '@/game/loop';
import {
  closeRun,
  configureSessions,
  currentSession,
  openRun,
  resumeRun,
  session,
  type RunSession,
} from '@/game/session';
import * as S from '@/game/state';
import { createMeta, type Meta } from '@/meta';
import { Bosses, Characters, Events } from '@/sim/registry';
import { botInputs } from '../../tools/bot/bot';

let meta: Meta;

function fresh(): Meta {
  const m = createMeta({ storage: null, page: null, host: () => null });
  m.load();
  return m;
}

function start(): RunSession {
  const charId = Characters.all().find((c) => c.unlock === undefined)?.id ?? Characters.ids()[0]!;
  const s = openRun({ charId, weaponId: null, depth: 0, whims: [], mode: 'story', seed: 'game-test' });
  expect(s).not.toBeNull();
  s!.setInputSource((w, frames) => {
    botInputs(w, frames, 1);
  });
  return s!;
}

/** 덧판 하나가 하듯: 신호를 보고 한 가지를 고른다. 한 일이 있으면 true */
function answer(): boolean {
  const ph = S.phase.value;
  if (S.story.value) return session.ackStory();
  if (ph === 'map') {
    const m = S.map.value!;
    expect(m.choices.length).toBeGreaterThan(0);
    // 우두머리 길목이 있으면 그리로, 아니면 첫 길
    const nodes = m.nodes;
    const pick = m.choices.find((id) => nodes[id]!.kind === 'boss') ?? m.choices[0]!;
    return session.pickNode(pick);
  }
  const o = S.offer.value;
  if (!o) return false;
  switch (o.kind) {
    case 'levelup':
    case 'reward':
      return session.choose(0) || session.skipOffer();
    case 'shop':
      return session.leaveOffer();
    case 'rest':
      return (o.canTrain && session.restChoose('train')) || (o.canHeal && session.restChoose('heal')) || session.leaveOffer();
    case 'event':
      if (o.resolved !== null) return session.eventDone();
      for (let i = 0; i < 6; i++) if (session.eventChoose(i)) return true;
      return session.leaveOffer();
  }
}

/** 싸움은 틱으로, 그 밖은 answer 로. until 이 참이 될 때까지 */
function drive(s: RunSession, until: () => boolean, maxTicks = 60 * 60 * 30): void {
  for (let i = 0; i < maxTicks && !until(); i++) {
    if (S.phase.value === 'combat') {
      if (S.bossIntro.value) session.skipBossIntro();
      s.tick();
      if (i % 5 === 0) s.frame(5 / 60);
    } else if (S.phase.value === 'ended') {
      break;
    } else {
      expect(answer()).toBe(true);
    }
  }
}

beforeEach(() => {
  meta = fresh();
  configureSessions({ meta });
});

afterEach(() => {
  closeRun(null);
});

describe('판을 열고 지도에 선다', () => {
  it('새 판은 지도에서 시작하고, 지도·숫자 신호가 선다', () => {
    const s = start();
    expect(screen.value).toBe('run');
    // 콘텐츠에 판 첫머리 이야기가 있으면 그것부터 뜬다. 다 읽으면 지도
    for (let i = 0; i < 4 && S.story.value; i++) {
      expect(S.phase.value).toBe('story');
      expect(session.ackStory()).toBe(true);
    }
    expect(S.phase.value).toBe('map');
    const m = S.map.value!;
    expect(m.act).toBe(1);
    expect(m.at).toBe(-1);
    expect(m.choices.length).toBeGreaterThan(0);
    for (const id of m.choices) expect(m.nodes[id]!.col).toBe(0);
    const h = S.hudTick.value!;
    expect(h.level).toBe(1);
    expect(h.hp).toBe(h.maxHp);
    expect(h.build.charId).toBe(s.run.config.players[0]!.charId);
    expect(h.build.weapon.level).toBe(1);
    // 지도에 섰으니 이어하기가 남았다
    expect(meta.savedRun()).not.toBeNull();
  });

  it('신호의 값은 엔진의 객체가 아니다 (덧판이 쥐고 있어도 판이 바뀌지 않는다)', () => {
    const s = start();
    // 판 첫머리 이야기가 있으면 다 읽어야 지도가 깔린다
    for (let i = 0; i < 4 && S.story.value; i++) session.ackStory();
    const m = S.map.value!;
    expect(m.nodes.length).toBeGreaterThan(0);
    expect(m.nodes).not.toBe(s.run.map.nodes);
    expect(m.nodes[0]).not.toBe(s.run.map.nodes[0]);
  });
});

describe('한 경을 끝까지', () => {
  it('싸움 · 단계 올림 · 보상 · 우두머리 쪽지 · 다음 경으로', () => {
    const s = start();
    const seenPhases = new Set<string>();
    const seenOffers = new Set<string>();
    let keys = 0;
    let lastKey = S.offerKey.value;
    let introBlocked = false;
    let hudInFight = 0;
    let lastHud = S.hudTick.value;
    const arena = { combat: 0, reward: 0, map: 0, other: 0 };
    // 둘째 경의 지도에 설 때까지 (경 첫머리 이야기가 있으면 그것도 읽는다)
    for (let i = 0; i < 60 * 60 * 40 && !(s.run.act === 2 && S.phase.value === 'map') && S.phase.value !== 'ended'; i++) {
      seenPhases.add(S.phase.value!);
      // 싸움터는 싸움과 그 직후의 보상 고르기 동안만 그린다
      const ph = S.phase.value;
      const shown = s.arenaVisible();
      if (ph === 'combat' || ph === 'levelup') arena.combat += shown ? 0 : 1;
      else if (ph === 'offer' && S.offer.value?.kind === 'reward') arena.reward += shown ? 0 : 1;
      else if (ph === 'map') arena.map += shown ? 1 : 0;
      else arena.other += shown ? 1 : 0;
      if (S.offer.value) seenOffers.add(S.offer.value.kind);
      if (S.offerKey.value !== lastKey) {
        keys++;
        lastKey = S.offerKey.value;
      }
      if (S.phase.value === 'combat') {
        if (S.bossIntro.value) {
          // 쪽지가 떠 있는 동안은 세계가 서 있다
          const t0 = s.run.world.tick;
          s.tick();
          s.tick();
          expect(s.run.world.tick).toBe(t0);
          expect(s.held()).toBe(true);
          introBlocked = true;
          session.skipBossIntro();
        }
        s.tick();
        if (i % 6 === 0) {
          s.frame(6 / 60);
          if (S.hudTick.value !== lastHud) hudInFight++;
          lastHud = S.hudTick.value;
        }
      } else {
        expect(answer()).toBe(true);
      }
    }
    expect(S.phase.value).not.toBe('ended');
    expect(s.run.act).toBe(2);
    for (const p of ['map', 'combat', 'levelup', 'offer']) expect(seenPhases.has(p), p).toBe(true);
    expect(seenOffers.has('levelup')).toBe(true);
    expect(seenOffers.has('reward')).toBe(true);
    expect(introBlocked).toBe(true);
    expect(keys).toBeGreaterThan(3);
    expect(hudInFight).toBeGreaterThan(20);
    expect(arena).toEqual({ combat: 0, reward: 0, map: 0, other: 0 });
    // 우두머리를 만났고, 만난 닭은 도감에 남았다
    expect(s.run.bossKills.length).toBe(1);
    expect(meta.hasSeen(s.run.bossKills[0]!)).toBe(true);
    expect(Object.keys(meta.save.value.codex.seen).length).toBeGreaterThan(3);
    // 새 경의 지도로 이어하기가 갈렸다
    expect(S.map.value!.act).toBe(2);
    const saved = meta.savedRun()!;
    expect((saved.state as { act: number }).act).toBe(2);
  });
});

describe('이어하기', () => {
  it('길목 몇 개를 지난 뒤 저장에서 되살리면 같은 자리에 선다', () => {
    const s = start();
    drive(s, () => S.phase.value === 'map' && s.run.depth >= 2);
    const depth = s.run.depth;
    const at = s.run.map.at;
    const level = s.run.level;
    closeRun('title');
    expect(S.phase.value).toBeNull();
    expect(S.map.value).toBeNull();
    const back = resumeRun();
    expect(back).not.toBeNull();
    expect(currentSession()).toBe(back);
    expect(S.phase.value).toBe('map');
    expect(back!.run.depth).toBe(depth);
    expect(back!.run.map.at).toBe(at);
    expect(back!.run.level).toBe(level);
    expect(S.map.value!.at).toBe(at);
  });

  it('깨진 저장은 치우고 알림을 띄운다 (던지지 않는다)', () => {
    meta.saveRun({ v: 1, config: {}, state: { nonsense: true }, savedAt: 1 });
    const before = S.toast.value?.id ?? 0;
    expect(resumeRun()).toBeNull();
    expect(meta.savedRun()).toBeNull();
    expect(S.toast.value!.id).toBeGreaterThan(before);
    expect(currentSession()).toBeNull();
  });

  it('저장이 없으면 알림만', () => {
    expect(resumeRun()).toBeNull();
    expect(S.toast.value).not.toBeNull();
  });
});

describe('멈춤 · 그만두기 · 결과 · 다시', () => {
  it('멈춘 동안 세계가 서고, 조작은 국면에 따라 켜지고 꺼진다', () => {
    const calls: boolean[] = [];
    const input = fakeInput(calls);
    configureSessions({ meta, input });
    const s = start();
    expect(calls.at(-1)).toBe(false);
    drive(s, () => S.phase.value === 'combat');
    expect(calls.at(-1)).toBe(true);
    expect(session.pause()).toBe(true);
    expect(S.paused.value).toBe(true);
    expect(calls.at(-1)).toBe(false);
    const t0 = s.run.world.tick;
    s.tick();
    expect(s.run.world.tick).toBe(t0);
    expect(session.pause()).toBe(false);
    expect(session.togglePause()).toBe(true);
    expect(S.paused.value).toBe(false);
    expect(calls.at(-1)).toBe(true);
    s.tick();
    expect(s.run.world.tick).toBe(t0 + 1);
  });

  it('싸움 도중에 우두머리 쪽지가 뜨면(우두머리 둘의 둘째) 조작이 꺼지고, 닫으면 다시 켜진다', () => {
    const calls: boolean[] = [];
    configureSessions({ meta, input: fakeInput(calls) });
    const s = start();
    drive(s, () => S.phase.value === 'combat');
    expect(calls.at(-1)).toBe(true);
    s.onBossIntro(Bosses.ids()[0]!);
    expect(S.bossIntro.value).not.toBeNull();
    expect(calls.at(-1)).toBe(false);
    session.skipBossIntro();
    expect(calls.at(-1)).toBe(true);
  });

  it('그만두면 진 판으로 끝나고, 굴에 결과가 들어가고, 이어하기는 지워진다', () => {
    const s = start();
    drive(s, () => S.phase.value === 'combat');
    for (let i = 0; i < 600; i++) s.tick();
    const runsBefore = meta.save.value.counters.runs ?? 0;
    const xpBefore = meta.save.value.account.xp;
    session.pause();
    session.giveUp();
    expect(S.phase.value).toBe('ended');
    expect(S.paused.value).toBe(false);
    const r = S.results.value!;
    expect(r.won).toBe(false);
    expect(r.result.time).toBeGreaterThan(0);
    expect(r.rewards.levelAfter).toBeGreaterThanOrEqual(r.rewards.levelBefore);
    // 밤눈 막대는 결과를 넣기 전 값에서부터 찬다
    expect(r.accountXpBefore).toBe(xpBefore);
    expect(meta.save.value.account.xp).toBe(xpBefore + r.rewards.accountXp);
    expect(r.seed).toBe(s.run.config.seed);
    // 첫 길목의 싸움 가운데서 접었다: 아무 길목도 끝내지 않은 빈 판이라 판 수에 들지 않고 새벽의 토막도 없다
    expect(r.result.idle).toBe(true);
    expect(r.storyId).toBeNull();
    expect(meta.save.value.counters.runs ?? 0).toBe(runsBefore);
    expect(meta.savedRun()).toBeNull();
    // 끝난 판에서는 멈출 수도, 고를 수도 없다
    expect(session.pause()).toBe(false);
    expect(session.choose(0)).toBe(false);
  });

  it('다시: 같은 밤손님으로 새 판, 남는 것이 없다', () => {
    const s = start();
    drive(s, () => S.phase.value === 'combat');
    for (let i = 0; i < 300; i++) s.tick();
    session.pause();
    session.giveUp();
    const oldSeed = s.run.config.seed;
    session.again();
    const n = currentSession()!;
    expect(n).not.toBe(s);
    expect(s.isClosed).toBe(true);
    expect(n.run.config.players[0]!.charId).toBe(s.run.config.players[0]!.charId);
    expect(n.run.config.seed).not.toBe(oldSeed);
    expect(S.phase.value).toBe('map');
    expect(S.results.value).toBeNull();
    expect(S.paused.value).toBe(false);
    expect(S.bossIntro.value).toBeNull();
    expect(S.offer.value).toBeNull();
    expect(S.hudTick.value!.level).toBe(1);
    expect(S.hudTick.value!.kills).toBe(0);
    expect(S.map.value!.at).toBe(-1);
  });

  it('굴로: 화면이 굴이 되고 판 신호가 비고, 덧판의 메서드는 아무 일도 하지 않는다', () => {
    start();
    session.toHub();
    expect(screen.value).toBe('hub');
    expect(currentSession()).toBeNull();
    expect(S.phase.value).toBeNull();
    expect(S.map.value).toBeNull();
    expect(S.hudTick.value).toBeNull();
    expect(session.pickNode(0)).toBe(false);
    expect(session.pause()).toBe(false);
  });
});

describe('고장', () => {
  it('틱이 던지면 루프가 서고 고장 쪽지가 뜬다. 굴로 가면 쪽지가 걷히고 저장은 남는다', () => {
    const s = start();
    drive(s, () => S.phase.value === 'combat');
    s.setInputSource(() => {
      throw new Error('일부러 던짐\n둘째 줄');
    });
    const loop = new FixedLoop(
      {
        tick: () => s.tick(),
        draw: (_a, dt) => s.frame(dt),
        held: () => s.held(),
        onError: (err, where) => s.fail(err, where),
      },
      null,
    );
    const errors: unknown[] = [];
    const orig = console.error;
    console.error = (...a: unknown[]) => errors.push(a);
    try {
      expect(loop.advance(0.05)).toBe(-1);
    } finally {
      console.error = orig;
    }
    expect(errors.length).toBe(1);
    expect(S.crash.value).toEqual({ message: '일부러 던짐', where: 'tick' });
    expect(s.held()).toBe(true);
    // 고장 뒤에는 고르기도 받지 않는다
    expect(session.pause()).toBe(false);
    expect(meta.savedRun()).not.toBeNull();
    session.toHub();
    expect(S.crash.value).toBeNull();
    expect(screen.value).toBe('hub');
    expect(meta.savedRun()).not.toBeNull();
  });

  it('고르기 메서드 안에서 던져도 고장 쪽지로 받는다', () => {
    const s = start();
    const orig = s.run.pickNode.bind(s.run);
    s.run.pickNode = () => {
      throw new Error('길이 무너졌다');
    };
    const errs: unknown[] = [];
    const o = console.error;
    console.error = (...a: unknown[]) => errs.push(a);
    try {
      expect(session.pickNode(S.map.value!.choices[0]!)).toBe(false);
    } finally {
      console.error = o;
      s.run.pickNode = orig;
    }
    expect(S.crash.value?.where).toBe('action');
  });
});

describe('첫 몸짓 기다리기', () => {
  /** 이 기기의 사람이 대는 조작 (봇 없이). move 를 바꾸면 다음 틱부터 그 몸짓이 들어간다 */
  function human() {
    const frame = { mx: 0, my: 0, aim: 0, aimDist: 200, fire: false, dash: false, skill: false, interact: false };
    const input = { ...fakeInput([]), sample: () => frame } as unknown as import('@/input/types').InputManager;
    configureSessions({ meta, input });
    const charId = Characters.all().find((c) => c.unlock === undefined)?.id ?? Characters.ids()[0]!;
    const s = openRun({ charId, weaponId: null, depth: 0, whims: [], mode: 'story', seed: 'game-test' })!;
    for (let i = 0; i < 20 && S.phase.value !== 'combat'; i++) expect(answer()).toBe(true);
    expect(S.phase.value).toBe('combat');
    return { s, frame };
  }

  it('첫 판의 첫 싸움은 밤손님이 움직일 때까지 서 있고, 안내는 그동안 움직이기에 머문다', () => {
    const { s, frame } = human();
    const t0 = s.run.world.tick;
    for (let i = 0; i < 60 * 12; i++) {
      s.tick();
      if (i % 6 === 0) s.frame(6 / 60);
    }
    expect(s.run.world.tick).toBe(t0);
    expect(S.guide.value?.id).toBe('move');
    frame.mx = 1;
    s.tick();
    expect(s.run.world.tick).toBe(t0 + 1);
    // 한 번 움직인 뒤에는 손을 떼도 판이 흐른다
    frame.mx = 0;
    s.tick();
    expect(s.run.world.tick).toBe(t0 + 2);
  });

  it('안내를 다 본 굴, 봇이 조작을 대는 판은 기다리지 않는다', () => {
    meta.setSettings({ seenGuide: true });
    const { s } = human();
    const t0 = s.run.world.tick;
    s.tick();
    expect(s.run.world.tick).toBe(t0 + 1);
    closeRun(null);
    meta = fresh();
    configureSessions({ meta });
    expect(meta.save.value.settings.seenGuide).toBe(false);
    const b = start();
    drive(b, () => S.phase.value === 'combat');
    const t1 = b.run.world.tick;
    b.tick();
    expect(b.run.world.tick).toBe(t1 + 1);
  });
});

describe('사건 지나가기', () => {
  it('엽전이 모자라 고를 말이 없을 때만 지나갈 수 있다', () => {
    const s = start();
    expect(session.canLeaveEvent()).toBe(false);
    if (Events.all().length === 0) return;
    // 사건이 있으면: 사건 길목까지 몰고 가서 확인한다
    drive(s, () => S.offer.value?.kind === 'event' || s.run.act > 1);
    const o = S.offer.value;
    if (o?.kind !== 'event') return;
    const def = Events.get(o.eventId);
    const coins = S.hudTick.value!.coins;
    expect(session.canLeaveEvent()).toBe(!def.choices.some((c) => (c.cost ?? 0) <= coins));
  });
});

function fakeInput(calls: boolean[]) {
  const sig = { value: 'keyboard' as const, peek: () => 'keyboard' as const };
  return {
    sample: () => ({ mx: 0, my: 0, aim: 0, aimDist: 200, fire: false, dash: false, skill: false, interact: false }),
    device: sig,
    detailHeld: { value: false, peek: () => false },
    onMenu: () => () => {},
    setEnabled: (on: boolean) => calls.push(on),
    vibrate: () => {},
    setTouchHints: () => {},
    destroy: () => {},
  } as unknown as import('@/input/types').InputManager;
}
