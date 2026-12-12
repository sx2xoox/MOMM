/**
 * 개발 도구 (개발 서버에서만 읽힌다. 빌드에는 들어가지 않는다).
 *
 * 주소 뒤에 붙이는 값:
 *  ?pilot=1 | ?pilot=<ms>   싸움 밖의 고르기(지도·단계 올림·보상·장터·쉼터·사건·이야기·우두머리 쪽지)를 대신 한다.
 *                           그 국면에 <ms>(기본 700) 머물면 하나 고른다 — 덧판이 없어도 판이 굴러간다.
 *  ?bot=1 | ?bot=<0..1>     싸움을 봇이 한다 (tools/bot 의 botInputs, 값 = 눈썰미 care, 기본 1)
 *  ?speed=<n>               빨리 감기 (봇 시험: 4)
 *  ?play=1                  제목을 건너뛰고 곧장 새 판을 연다
 *  ?force=<무엇>            그 국면까지 곧장 몰고 가서 멈춘다 (덧판을 찍어 볼 때). 무엇:
 *                           map · combat · hunt · levelup · reward · chest · shop · rest · event · story · bossintro ·
 *                           boss · pause · guide · results · victory · crash
 *  ?coins=<n>               force 뒤 엽전을 이만큼으로 (장터 "살 수 있다/없다" 보기. 열린 사건의 "고를 수 있다"도 다시 잰다)
 *  ?event=<id>              force=event 와 함께: 그 사건을 연다 (없는 id 면 콘솔에 적고 아무 사건이나)
 *  ?act=<n>                 force 전에 그 경으로 건너뛴다 (지도의 경 제목 보기)
 *  ?guide=1                 force 와 함께: 첫 판 안내도 띄운다 (기본은 force=guide 일 때만)
 *  ?mode=<story|endless|daily|custom>  ?play·?force 로 여는 판의 방식 (끝없는 밤의 돌이 지도: ?force=map&mode=endless&act=6)
 *  ?samples=1               콘텐츠에 사건·이야기가 아직 없으면 견본 하나씩을 들인다 (진짜 판에서 사건 길목·이야기를 거쳐 보려고)
 *
 * ?play·?force 를 쓰면서 ?save 를 주지 않으면 굴은 기억 속에만 쓴다(진짜 저장을 건드리지 않는다).
 *
 * window.__cheotdak (콘솔·시험 스크립트용):
 *   session · run · state() · force(kind, eventId?) · pilot(ms|0) · bot(care|null) · speed(n) · coins(n) · stress(n)
 *   advise() — 지금 고르기에서 봇이 누를 자리 · mapInfo() — 지도의 길목들 · offer() — 지금 고르기의 사본
 *   ui — 덧판이 부르는 것과 같은 메서드 묶음 (ui.choose(0), ui.giveUp(), ui.again() …)
 *   measure(frames, keep) — 프레임 사이 시간과 한 프레임 일 시간의 p50/p95 (keep > 0: 30장마다 닭을 그 수까지 채운다)
 */
import { effect } from '@preact/signals';
import { meta } from '@/meta';
import { Biomes, Characters, Events, Stories, defineEvent, defineStory } from '@/sim/registry';
import { choiceOpen, optionScore, pilotStep, type Run } from '@/sim/run';
import type { InputFrame } from '@/input/types';
import { spawnTestFlock } from '@/sim/testkit';
import type { NodeKind, RunMode, UpgradeOption } from '@/sim/types';
import type { World } from '@/sim/world';
import { botInputs } from '../../tools/bot/bot';
import { screen, type StartOptions } from './bridge';
import type { Game } from './game';
import { activeSession, closeRun, currentSession, openRun, session, type RunSession } from './session';
import * as S from './state';

export type ForceKind =
  | 'map'
  | 'combat'
  | 'hunt'
  | 'levelup'
  | 'reward'
  | 'chest'
  | 'shop'
  | 'rest'
  | 'event'
  | 'story'
  | 'bossintro'
  | 'boss'
  | 'pause'
  | 'guide'
  | 'results'
  | 'victory'
  | 'crash';

const q = (): URLSearchParams => new URLSearchParams(location.search);

interface DevState {
  pilotMs: number;
  care: number | null;
  speed: number;
}

/** meta.load() 전에 부른다: ?play·?force 이고 ?save 가 없으면 굴을 기억 속에만 쓴다 */
export function devBeforeLoad(): void {
  const p = q();
  if ((p.has('play') || p.has('force')) && !p.has('save') && !p.has('fill') && !p.has('fixtures')) meta.useStorage(null);
}

/** 제목이 뜬 뒤에 부른다 */
export function installDev(game: Game): void {
  const p = q();
  if (p.has('samples')) {
    ensureSampleEvent();
    ensureSampleStory();
  }
  const st: DevState = {
    pilotMs: p.has('pilot') ? Math.max(50, Number(p.get('pilot')) > 1 ? Number(p.get('pilot')) : 700) : 0,
    care: p.has('bot') ? clamp01(Number(p.get('bot')) > 0 && Number(p.get('bot')) <= 1 ? Number(p.get('bot')) : 1) : null,
    speed: Math.max(0.1, Number(p.get('speed')) || 1),
  };
  game.loop.speed = st.speed;

  const apply = (s: RunSession): void => {
    s.pilotDelay = st.pilotMs / 1000;
    if (st.care === null) s.setInputSource(null);
    else {
      const care = st.care;
      s.setInputSource((world, frames) => {
        botInputs(world, frames, care);
      });
    }
  };
  effect(() => {
    const s = activeSession.value;
    if (s) apply(s);
  });

  const api = {
    game,
    get session(): RunSession | null {
      return currentSession();
    },
    get run(): Run | null {
      return currentSession()?.run ?? null;
    },
    ui: session,
    /** 시험 스크립트가 읽기 좋은 지금 */
    state() {
      const s = currentSession();
      const o = S.offer.value;
      return {
        screen: screen.value,
        phase: S.phase.value,
        offer: o ? o.kind : null,
        offerKey: S.offerKey.value,
        act: s?.run.act ?? 0,
        steps: s?.run.depth ?? 0,
        level: s?.run.level ?? 0,
        node: s?.run.node?.kind ?? null,
        live: s ? s.run.world.enemies.filter((e) => !e.dead).length : 0,
        hp: s?.player ? Math.ceil(s.player.hp) : 0,
        coins: s?.player?.coins ?? 0,
        cards: s?.player ? s.player.cards.reduce((n, c) => n + c.stacks, 0) : 0,
        saved: meta.savedRun() !== null,
        bossIntro: S.bossIntro.value?.bossId ?? null,
        story: S.story.value?.id ?? null,
        results: S.results.value ? (S.results.value.won ? 'won' : 'lost') : null,
        paused: S.paused.value,
        guide: S.guide.value?.id ?? null,
        crash: S.crash.value?.message ?? null,
        dropped: game.loop.dropped,
        speed: game.loop.speed,
      };
    },
    force: (kind: ForceKind, eventId?: string) => force(kind, eventId),
    pilot(ms: number) {
      st.pilotMs = ms;
      const s = currentSession();
      if (s) apply(s);
    },
    bot(care: number | null) {
      st.care = care;
      const s = currentSession();
      if (s) apply(s);
    },
    speed(n: number) {
      st.speed = n;
      game.loop.speed = n;
    },
    coins(n: number) {
      const s = currentSession();
      const pl = s?.player;
      if (!s || !pl) return;
      pl.coins = n;
      // 열린 사건의 "말마다 고를 수 있는가"는 사건이 열릴 때 판 진행 층이 잰 것이다: 바뀐 엽전으로 다시 잰다
      const o = s.run.offer;
      if (o?.kind === 'event') {
        const def = Events.find(o.eventId);
        if (def) o.open = def.choices.map((c) => choiceOpen(c, pl.coins, pl.cards.length));
      }
      s.refresh();
    },
    stress: (n: number) => stress(n),
    /** 시험 스크립트가 덧판을 눌러 고를 때 무엇을 누를지: 봇이 고를 자리 (판을 움직이지는 않는다) */
    advise: () => advise(),
    /** 지도 (길 찾기용): 길목 id · 갈래 · 열 · 이어진 길 · 지나왔나, 지금 자리, 고를 수 있는 길목 */
    mapInfo() {
      const run = currentSession()?.run;
      if (!run) return null;
      return {
        act: run.act,
        at: run.map.at,
        choices: run.choices().map((n) => n.id),
        nodes: run.map.nodes.map((n) => ({ id: n.id, kind: n.kind, col: n.col, next: n.next.slice(), visited: n.visited })),
      };
    },
    /** 고르기 (시험 스크립트의 확인용 사본) */
    offer: () => (S.offer.value ? JSON.parse(JSON.stringify(S.offer.value)) : null),
    measure: (frames = 600, keep = 0) => measure(game, frames, keep),
  };
  (window as unknown as { __cheotdak: typeof api }).__cheotdak = api;

  const kind = p.get('force') as ForceKind | null;
  if (kind) {
    force(kind, p.get('event') ?? undefined);
    const c = p.get('coins');
    if (c !== null) api.coins(Number(c) || 0);
  } else if (p.has('play')) {
    openRun(defaultStart());
  }
}

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

/** 굴에 남은 마지막 출발 설정 (없으면 처음 밤손님) */
export function defaultStart(): StartOptions {
  const last = meta.save.value.last;
  const chars = Characters.all().filter((c) => meta.isUnlocked(c));
  const charId = chars.find((c) => c.id === last.charId)?.id ?? chars[0]?.id ?? Characters.ids()[0] ?? '';
  const want = q().get('mode');
  const mode: RunMode = want === 'endless' || want === 'daily' || want === 'custom' ? want : 'story';
  return { charId, weaponId: null, depth: 0, whims: [], mode };
}

/** 지금 고르기에서 봇이 누를 자리. levelup·reward: 패 번호, shop: 살 물건 번호(없으면 -1), rest: 'heal' | 'train' | null */
function advise(): { pick: number; rest: 'heal' | 'train' | null } | null {
  const s = currentSession();
  const p = s?.player;
  const o = s?.run.offer ?? null;
  if (!s || !p || o === null) return null;
  const hp = p.maxHp > 0 ? p.hp / p.maxHp : 1;
  switch (o.kind) {
    case 'levelup':
    case 'reward': {
      let at = -1;
      let top = -Infinity;
      o.options.forEach((opt, i) => {
        const v = optionScore(opt, p);
        if (v > top) {
          top = v;
          at = i;
        }
      });
      return { pick: at, rest: null };
    }
    case 'shop': {
      const heal = o.items.findIndex((it) => !it.sold && it.option.kind === 'heal' && it.price <= p.coins);
      if (heal >= 0 && hp < 0.6) return { pick: heal, rest: null };
      let at = -1;
      let top = 0;
      o.items.forEach((it, i) => {
        const k = it.option.kind;
        if (it.sold || it.price > p.coins || k === 'heal' || k === 'removeCard' || k === 'reroll') return;
        const v = optionScore(it.option as UpgradeOption, p);
        if (v > top) {
          top = v;
          at = i;
        }
      });
      return { pick: at, rest: null };
    }
    case 'rest':
      if (o.canHeal && hp < 0.65) return { pick: 0, rest: 'heal' };
      if (o.canTrain) return { pick: 1, rest: 'train' };
      return o.canHeal ? { pick: 0, rest: 'heal' } : { pick: -1, rest: null };
    case 'event': {
      const def = Events.find(o.eventId);
      const i = def ? def.choices.findIndex((c) => (c.cost ?? 0) <= p.coins) : -1;
      return { pick: i, rest: null };
    }
  }
}

// ── 국면으로 몰고 가기 ──────────────────────────────────────────────────────

const NODE_OF: Partial<Record<ForceKind, NodeKind>> = {
  combat: 'fight',
  levelup: 'fight',
  reward: 'fight',
  pause: 'fight',
  guide: 'fight',
  hunt: 'hunt',
  chest: 'chest',
  shop: 'shop',
  rest: 'rest',
  event: 'event',
  boss: 'boss',
  bossintro: 'boss',
};

/**
 * 그 국면까지 판을 몬다 (멈춰 서서 덧판이 뜨게). 판이 없으면 새로 연다.
 * eventId: kind 가 'event' 일 때 그 사건을 연다 (새 판을 열어, 다음 사건 길목에 그 사건을 미리 놓는다)
 */
export function force(kind: ForceKind, eventId?: string): boolean {
  if (kind === 'story') ensureSampleStory();
  if (kind === 'event') ensureSampleEvent();
  let wantEvent = kind === 'event' && eventId ? eventId : null;
  if (wantEvent !== null && !Events.has(wantEvent)) {
    console.warn(`[dev] 없는 사건: ${wantEvent} (아무 사건이나 연다). 있는 것: ${Events.ids().join(', ')}`);
    wantEvent = null;
  }
  // 첫 판 안내는 ?force=guide 이거나 ?guide=1 일 때만 (다른 덧판을 찍을 때 가리지 않게)
  if (kind === 'guide' || q().has('guide')) meta.setSettings({ seenGuide: false });
  else meta.setSettings({ seenGuide: true });

  // 이야기와 안내는 판의 처음에 나온다: 새로 연다
  let s = currentSession();
  // 고른 사건은 이 판에서 이미 나왔을 수 있다(나온 사건은 다시 나오지 않는다): 새 판에서 연다
  if (!s || kind === 'story' || kind === 'guide' || wantEvent !== null || s.run.phase === 'ended') {
    closeRun(null);
    s = openRun(defaultStart());
  }
  if (!s) return false;
  const act = Number(q().get('act'));
  if (act > 1) jumpAct(s.run, act);
  if (kind === 'bossintro') s.autoCloseBossIntro = false;

  const run = s.run;
  const want = NODE_OF[kind];
  const frames: Array<InputFrame | null> = [];
  for (let guard = 0; guard < 400_000; guard++) {
    if (reached(s, kind)) break;
    const ph = run.phase;
    if (ph === 'ended') break;
    if (ph === 'story') {
      run.ackStory();
      continue;
    }
    if (ph === 'map') {
      if (kind === 'map') break;
      if (want) jumpTo(run, want, wantEvent);
      else pilotStep(run);
      continue;
    }
    if (ph === 'combat') {
      if (S.bossIntro.peek() !== null && kind !== 'bossintro') s.skipBossIntro();
      run.step(botInputs(run.world, frames, 1));
      run.world.fx.length = 0;
      continue;
    }
    pilotStep(run);
  }
  s.refresh();

  switch (kind) {
    case 'pause':
      s.pause();
      break;
    case 'results':
      s.giveUp();
      break;
    case 'victory': {
      s.giveUp();
      const r = S.results.peek();
      if (r) S.results.value = { ...r, won: true, result: { ...r.result, won: true } };
      break;
    }
    case 'crash':
      s.fail(new Error('개발 도구가 일부러 멈췄다'), 'dev');
      break;
  }
  return true;
}

function reached(s: RunSession, kind: ForceKind): boolean {
  const run = s.run;
  const ph = run.phase;
  const o = run.offer;
  switch (kind) {
    case 'map':
      return ph === 'map';
    case 'combat':
    case 'hunt':
    case 'pause':
    case 'guide':
    case 'results':
    case 'victory':
    case 'crash':
      return ph === 'combat' && S.bossIntro.peek() === null;
    case 'boss':
      return ph === 'combat' && run.world.spec?.kind === 'boss' && S.bossIntro.peek() === null;
    case 'bossintro':
      return S.bossIntro.peek() !== null;
    case 'levelup':
      return ph === 'levelup';
    case 'reward':
      return ph === 'offer' && o?.kind === 'reward' && o.from !== 'chest';
    case 'chest':
      return ph === 'offer' && o?.kind === 'reward' && o.from === 'chest';
    case 'shop':
    case 'rest':
    case 'event':
      return ph === 'offer' && o?.kind === kind;
    case 'story':
      return ph === 'story';
  }
}

/**
 * 지도에서 그 갈래의 길목으로 곧장 간다 (없으면 아직 안 간 길목 하나를 그 갈래로 바꾼다).
 * eventId: 사건 길목이면 그 사건을 미리 놓는다 (판 진행 층은 길목에 놓인 사건이 아직 안 나온 것이면 그것을 연다)
 */
function jumpTo(run: Run, kind: NodeKind, eventId: string | null = null): void {
  const map = run.map;
  const ahead = map.nodes.filter((n) => !n.visited && (map.at < 0 || n.col > (map.nodes[map.at]?.col ?? -1)));
  let target = ahead.find((n) => n.kind === kind);
  if (!target && kind !== 'boss') {
    target = ahead.find((n) => n.kind !== 'boss' && n.col >= 1) ?? ahead.find((n) => n.kind !== 'boss');
    if (target) target.kind = kind;
  }
  if (!target) {
    pilotStep(run);
    return;
  }
  if (kind === 'event' && eventId !== null) target.eventId = eventId;
  if (!run.choices().some((n) => n.id === target!.id)) {
    const parent = map.nodes.find((n) => n.next.includes(target!.id));
    if (parent) {
      parent.visited = true;
      map.at = parent.id;
    } else {
      map.at = -1;
    }
  }
  if (!run.pickNode(target.id)) pilotStep(run);
}

/** 그 경으로 건너뛴다 (지도·무대·경 이름을 보려고) */
function jumpAct(run: Run, act: number): void {
  for (let guard = 0; guard < 2000 && run.act < act && run.phase !== 'ended'; guard++) {
    if (run.phase === 'map') {
      const boss = run.map.nodes.find((n) => n.kind === 'boss' && n.next.length === 0);
      const last = boss ?? run.map.nodes[run.map.nodes.length - 1]!;
      // 경의 끝 길목을 쉼터로 바꿔 지나간다 (싸우지 않고 다음 경으로)
      last.kind = 'rest';
      const parent = run.map.nodes.find((n) => n.next.includes(last.id));
      if (parent) run.map.at = parent.id;
      run.pickNode(last.id);
    } else if (run.phase === 'combat') {
      run.step(botInputs(run.world, [], 1));
      run.world.fx.length = 0;
    } else pilotStep(run);
  }
}

// ── 개발용 견본 (사건·이야기가 아직 하나도 없을 때만 들인다) ────────────────

function ensureSampleEvent(): void {
  if (Events.all().length > 0) return;
  defineEvent({
    id: 'dev.well',
    title: { ko: '마른 우물' },
    body: [{ ko: '우물 바닥에서 엽전 소리가 난다.' }, { ko: '두레박 줄은 반쯤 삭았다.' }],
    icon: { motif: 'question' },
    choices: [
      { label: { ko: '내려가 본다' }, hint: { ko: '체력을 조금 잃는다' }, outcome: [{ type: 'hurt', pct: 0.1 }, { type: 'coins', add: 40 }], after: { ko: '손바닥에 녹슨 엽전이 남았다.' } },
      { label: { ko: '엽전을 던진다' }, hint: { ko: '엽전 30' }, cost: 30, outcome: [{ type: 'heal', pct: 0.3 }], after: { ko: '물소리가 났다. 목이 축여졌다.' } },
      { label: { ko: '지나간다' }, outcome: [], after: { ko: '우물은 말이 없다.' } },
    ],
  });
}

function ensureSampleStory(): void {
  if (Stories.all().some((st) => st.when === 'intro')) return;
  defineStory({
    id: 'dev.intro',
    when: 'intro',
    lines: [{ ko: '밤에 닭이 울었다.' }, { ko: '좋은 징조는 아니다.' }, { ko: '닭장 단골들이 하나둘 길을 나선다.' }],
  });
}

// ── 재기 ────────────────────────────────────────────────────────────────────

/** 싸움터에 닭을 n 마리가 될 때까지 무리로 세운다 (프레임 시간 재기용) */
function stress(n: number): number {
  const s = currentSession();
  if (!s || s.run.phase !== 'combat') return 0;
  const world = s.run.world as unknown as World;
  const biome = Biomes.find(s.run.biomeId);
  const ids = biome ? biome.spawns.map((sp) => sp.enemy) : [];
  if (ids.length === 0) return 0;
  const p = s.player!;
  let i = 0;
  for (let guard = 0; guard < 200; guard++) {
    const live = world.enemies.filter((e) => !e.dead).length;
    if (live >= n) break;
    const a = (i * 2.399) % (Math.PI * 2);
    const r = 380 + (i % 5) * 60;
    const x = Math.max(-world.arena.w / 2 + 60, Math.min(world.arena.w / 2 - 60, p.x + Math.cos(a) * r));
    const y = Math.max(-world.arena.h / 2 + 60, Math.min(world.arena.h / 2 - 60, p.y + Math.sin(a) * r));
    try {
      spawnTestFlock(world, [{ enemy: ids[i % ids.length]!, count: Math.min(8, n - live) }], x, y);
    } catch {
      /* 막힌 자리: 다음 자리로 */
    }
    i++;
  }
  return world.enemies.filter((e) => !e.dead).length;
}

interface Measured {
  frames: number;
  interval: { p50: number; p95: number; max: number };
  work: { p50: number; p95: number; max: number };
  live: number;
  dropped: number;
}

/** 프레임 n 장 동안 프레임 사이 시간과 루프 일 시간(ms)을 잰다. keep > 0 이면 30장마다 닭을 그 수까지 채운다 */
function measure(game: Game, n: number, keep: number): Promise<Measured> {
  return new Promise((resolve) => {
    const gaps: number[] = [];
    const work: number[] = [];
    const dropped0 = game.loop.dropped;
    let last = performance.now();
    const step = (t: number): void => {
      gaps.push(t - last);
      work.push(game.loop.lastWorkMs);
      last = t;
      if (keep > 0 && gaps.length % 30 === 0) stress(keep);
      if (gaps.length < n + 1) requestAnimationFrame(step);
      else {
        gaps.shift();
        work.shift();
        const s = currentSession();
        resolve({
          frames: n,
          interval: pct(gaps),
          work: pct(work),
          live: s ? s.run.world.enemies.filter((e) => !e.dead).length : 0,
          dropped: game.loop.dropped - dropped0,
        });
      }
    };
    requestAnimationFrame(step);
  });
}

function pct(list: number[]): { p50: number; p95: number; max: number } {
  const a = list.slice().sort((x, y) => x - y);
  const at = (q: number): number => Math.round((a[Math.min(a.length - 1, Math.floor(q * a.length))] ?? 0) * 100) / 100;
  return { p50: at(0.5), p95: at(0.95), max: Math.round((a[a.length - 1] ?? 0) * 100) / 100 };
}
