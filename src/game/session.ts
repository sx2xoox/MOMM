/**
 * 판 하나를 쥐고 돌리는 것. 덧판(DOM)은 여기 `session` 의 메서드를 부르고 src/game/state.ts 의 신호를 읽는다.
 *
 *  - Run 을 만들고(굴이 짜 준 설정으로) 이어하기(Run.restore)도 여기서 한다.
 *  - 틱마다 이 기기의 밤손님 조작을 모아(입력 관리자 → InputFrame) run.step 에 넣는다.
 *  - world.fx 를 그림(연출 층)과 소리에 넘기고 비운다. 우두머리가 쓰러지면 잠깐 느리게.
 *  - 국면과 싸움의 거셈으로 음악을, 국면으로 싸움 조작의 켜고 끔을 정한다.
 *  - 길목 경계(지도)마다 이어하기를 남기고, 판이 끝나면 굴에 결과를 넣어 결과 신호를 띄운다.
 *  - 만난 닭·우두머리, 보인 패·재주는 도감에 "본 것"으로 남긴다.
 *
 * 이 파일은 DOM·캔버스를 모른다(시험에서 그대로 돈다). 그림·소리·입력은 SessionPorts 로 받는다.
 *
 * 함께하기가 끼어들 곳 (net):
 *  - 이미 있는 Run 둘레에 세우기: `const link = linkRunHooks(); const run = Run.create(cfg, link.hooks);
 *    const s = new RunSession(run, ports, { link })` — 그 뒤 adoptSession(s) 로 지금 판으로 삼는다.
 *  - 조작이 들어가는 곳: setInputSource(fn). fn(world, frames) 가 자리 번호마다 InputFrame 을 채운다
 *    (기본은 이 기기의 입력 관리자, 남의 자리는 null).
 *  - 틱 앞뒤에 끼우기: onTick(before, after) — after 에서 world.outbox 를 보내고 비우면 된다.
 *  - 고르기를 기다리는 남의 자리: waitingOn 신호, 끝나면 run.remoteDone(slot) 뒤 refresh().
 */
import { signal } from '@preact/signals';
import type { AudioApi } from '@/audio/api';
import { t } from '@/i18n/ko';
import { EMPTY_INPUT, type AimContext, type InputFrame, type InputManager } from '@/input/types';
import type { Meta } from '@/meta';
import type { SavedRun } from '@/meta/types';
import type { ChickenLook } from '@/render/look';
import { Biomes, Bosses, Enemies, Events, Stories } from '@/sim/registry';
import { OMEN_LINES, pilotStep, Run, RUN_SAVE_VERSION, storyDue, type RunHooks } from '@/sim/run';
import type { BiomeDef, FxEvent, Offer, Player, RunPhase, RunResult, WorldView } from '@/sim/types';
import { aimContext, emptyAimContext, type ScreenMap } from './aim';
import { screen, type StartOptions } from './bridge';
import { Guide } from './guide';
import { MusicDirector } from './music';
import * as S from './state';
import type { BuildView, GuideId, HudTick, MapView } from './state';

/** 우두머리 등장 쪽지가 떠 있는 시간(초) */
export const BOSS_INTRO_SECONDS = 1.8;
/** 우두머리가 쓰러질 때 느린 화면 */
export const BOSS_SLOW = { factor: 0.35, seconds: 0.8 } as const;
/** 덧판 숫자의 갱신 간격(초) ≈ 12Hz */
const HUD_EVERY = 1 / 12;
const MUSIC_EVERY = 0.4;

// ── 바깥과 잇는 곳 ──────────────────────────────────────────────────────────

/** 그림 쪽이 해 줄 일 (브라우저의 게임 호스트가 채운다. 시험에서는 없다) */
export interface SessionView {
  /** 새 싸움이 열렸다: 떠 있던 연출을 비우고, 바닥을 굽고, 이 싸움에 나올 닭을 미리 굽는다 */
  fightBegan(world: WorldView, biome: BiomeDef | null, looks: readonly ChickenLook[]): void;
  /** 이번 프레임의 연출 (배열은 그 뒤 세션이 비운다) */
  fx(events: readonly FxEvent[], world: WorldView): void;
  /** 월드 ↔ 화면 (겨눔에 쓴다) */
  screen(): ScreenMap | null;
  /** 느린 화면 */
  slow(factor: number, seconds: number): void;
}

export interface SessionPorts {
  meta: Meta;
  audio?: AudioApi | null;
  input?: InputManager | null;
  view?: SessionView | null;
}

/** 자리 번호마다 이번 틱의 조작을 채운다. 이 기기가 움직이지 않는 자리는 null 로 둔다 */
export type InputSource = (world: WorldView, frames: Array<InputFrame | null>) => void;

/**
 * Run 의 훅을 나중에 세션에 잇는다. Run.create 는 훅을 만들 때 받으므로, 세션보다 먼저 만든다.
 */
export interface RunLink {
  readonly hooks: Partial<RunHooks>;
  bind(s: RunSession | null): void;
}

export function linkRunHooks(meta: Pick<Meta, 'storySeen'>): RunLink {
  let target: RunSession | null = null;
  return {
    hooks: {
      phase: () => target?.onRunPhase(),
      bossIntro: (id) => target?.onBossIntro(id),
      saved: () => target?.onSaved(),
      ended: (r) => target?.onEnded(r),
      seenStory: (id) => meta.storySeen(id),
    },
    bind(s) {
      target = s;
    },
  };
}

// ── 판 하나 ─────────────────────────────────────────────────────────────────

export interface SessionOptions {
  link?: RunLink;
  /** 같은 판을 다시 할 때 쓸 출발 설정 (없으면 run.config 에서 짓는다) */
  start?: StartOptions;
  /** 첫 판 안내를 보일까 (기본: 굴의 settings.seenGuide 가 false 면) */
  guide?: boolean;
  /** 함께하기의 판: 멈춤 창을 열어도 판은 서지 않고(남은 계속 싸운다), 이어하기를 남기지 않는다 */
  coop?: boolean;
}

export class RunSession {
  readonly run: Run;
  readonly start: StartOptions;
  /** 개발용: 싸움 밖의 고르기를 대신 한다. 그 국면에 이만큼(초) 머물면 한 번 고른다. 0 = 끔 */
  pilotDelay = 0;
  /** 우두머리 등장 쪽지를 시간이 되면 저절로 닫는다 (개발 도구가 화면을 찍으려고 끈다) */
  autoCloseBossIntro = true;

  private readonly ports: SessionPorts;
  private readonly music: MusicDirector;
  private readonly guide: Guide;
  private readonly aim: AimContext = emptyAimContext();
  private readonly frames: Array<InputFrame | null> = [];
  private source: InputSource | null = null;
  private beforeTick: (() => void) | null = null;
  private afterTick: (() => void) | null = null;

  private closed = false;
  private crashed = false;
  private lastPhase: RunPhase | null = null;
  private lastOffer: Offer | null = null;
  private lastSpec: unknown = null;
  private savedKey = '';
  private fightTime = 0;
  private hudClock = 0;
  private musicClock = 0;
  private bossLeft = 0;
  private pilotClock = 0;
  private hudKey = '';
  private inputOn: boolean | null = null;
  private readonly seen = new Set<string>();
  private readonly seenSent = new Set<string>();
  private touchKey = '';
  /**
   * 싸움이 밤손님의 첫 몸짓(움직이기 · 쏘기 · 회피 · 고유 재주)을 기다린다. 기다리는 동안 판이 서 있다.
   *  - 첫 판의 싸움이 열릴 때: 안내를 읽는 사이에 닭이 달려들지 않게.
   *  - 우두머리 등장 쪽지가 닫힌 뒤: 쪽지가 저절로 닫혀도 우두머리는 밤손님이 움직일 때까지 서 있다.
   */
  private awaitIntent = false;
  /** 함께하기의 판 (SessionOptions.coop) */
  private readonly coop: boolean;

  constructor(run: Run, ports: SessionPorts, opts: SessionOptions = {}) {
    this.run = run;
    this.ports = ports;
    this.coop = opts.coop === true;
    this.start = opts.start ?? startOf(run);
    this.music = new MusicDirector((s) => ports.audio?.music(s));
    const settings = ports.meta.save.value.settings;
    this.guide = new Guide(opts.guide ?? !settings.seenGuide, {
      show: (h) => {
        if (S.guide.peek()?.text !== h?.text) S.guide.value = h;
      },
      text: (id) => this.guideText(id),
      done: () => {
        if (!this.ports.meta.save.value.settings.seenGuide) this.ports.meta.setSettings({ seenGuide: true });
      },
    });
    opts.link?.bind(this);
    for (const p of run.world.players) if (p.local) this.see(p.weapon.defId, p.charId);
    // 신호는 adoptSession 이 이 판을 지금 판으로 삼을 때 처음 채운다 (다른 판의 신호를 덮지 않게)
  }

  // ── 읽기 ──────────────────────────────────────────────────────────────────

  get world(): WorldView {
    return this.run.world;
  }

  /** 이 기기의 밤손님 (없으면 null) */
  get player(): Player | null {
    const list = this.run.world.players;
    for (const p of list) if (p.local) return p;
    return list[0] ?? null;
  }

  get isClosed(): boolean {
    return this.closed;
  }

  /**
   * 싸움터를 그릴 때: 싸움 중이거나, 싸움을 막 마치고 보상을 고르는 중 (닭이 흩어진 싸움터가 고르기 뒤에 멈춰 있다).
   * 그 밖(지도·장터·쉼터·사건·이야기)에는 싸움터가 비어 있다.
   */
  arenaVisible(): boolean {
    const run = this.run;
    if (run.world.inCombat) return true;
    return run.phase === 'offer' && run.offer?.kind === 'reward';
  }

  /** 함께하기의 판인가 (탭이 가려져도 틱을 잇는다: 이 기기가 서면 동무의 판이 선다) */
  get isCoop(): boolean {
    return this.coop;
  }

  /** 시뮬레이션을 세울 때: 싸움이 아니거나, 멈춤·우두머리 쪽지·고장 */
  held(): boolean {
    return this.closed || this.crashed || this.run.phase !== 'combat' || (S.paused.peek() && !this.coop) || S.bossIntro.peek() !== null;
  }

  // ── 바깥(함께하기·개발 도구)이 끼우는 곳 ────────────────────────────────────

  setInputSource(fn: InputSource | null): void {
    this.source = fn;
  }

  /** 틱 앞뒤에 할 일 (함께하기: after 에서 world.outbox 를 보내고 비운다) */
  onTick(before: (() => void) | null, after: (() => void) | null): void {
    this.beforeTick = before;
    this.afterTick = after;
  }

  // ── 루프가 부르는 것 ──────────────────────────────────────────────────────

  /** 시뮬레이션 한 틱 */
  tick(): void {
    if (this.held()) return;
    this.beforeTick?.();
    const frames = this.collectInputs();
    if (this.awaitIntent) {
      // 몸짓이 없으면 판을 세워 둔다 (안내의 시간만 흐른다)
      if (this.source === null && !this.intentIn(frames)) {
        this.fightTime += 1 / 60;
        return;
      }
      this.awaitIntent = false;
    }
    this.run.step(frames);
    this.fightTime += 1 / 60;
    this.afterTick?.();
    if (this.run.phase !== this.lastPhase) this.refresh();
  }

  /** 그림 한 장마다 (실제 시간 dt 초): 연출·소리를 넘기고, 덧판 숫자·음악·안내를 고친다 */
  frame(dt: number): void {
    if (this.closed) return;
    this.drainFx();
    if (this.crashed) return;

    if (this.bossLeft > 0 && this.autoCloseBossIntro) {
      this.bossLeft -= dt;
      if (this.bossLeft <= 0) this.skipBossIntro();
    }

    this.hudClock += dt;
    if (this.hudClock >= HUD_EVERY) {
      const step = this.hudClock;
      this.hudClock = 0;
      this.publishHud();
      this.watchSeen();
      this.guide.update(
        {
          phase: this.run.phase,
          fightTime: this.fightTime,
          world: this.run.world,
          player: this.player,
          covered: S.paused.peek() || S.bossIntro.peek() !== null,
          waiting: this.awaitIntent,
        },
        step,
      );
      this.touchHints();
    }

    this.musicClock += dt;
    if (this.musicClock >= MUSIC_EVERY) {
      this.updateMusic(this.musicClock);
      this.musicClock = 0;
    }

    if (!S.paused.peek()) this.ports.meta.addPlayTime(dt);

    if (this.pilotDelay > 0) this.drivePilot(dt);
  }

  // ── 덧판이 부르는 것 (전부 받아들였으면 true) ─────────────────────────────

  choose(i: number): boolean {
    return this.act(() => this.run.choose(i));
  }
  reroll(): boolean {
    return this.act(() => this.run.reroll());
  }
  banish(i: number): boolean {
    return this.act(() => this.run.banish(i));
  }
  skipOffer(): boolean {
    return this.act(() => this.run.skipOffer());
  }
  buy(i: number, cardId?: string): boolean {
    return this.act(() => this.run.buy(i, cardId));
  }
  leaveOffer(): boolean {
    return this.act(() => this.run.leaveOffer());
  }
  eventChoose(i: number): boolean {
    return this.act(() => this.run.eventChoose(i));
  }
  eventDone(): boolean {
    return this.act(() => this.run.eventDone());
  }
  restChoose(k: 'heal' | 'train'): boolean {
    return this.act(() => this.run.restChoose(k));
  }
  pickNode(id: number): boolean {
    return this.act(() => this.run.pickNode(id));
  }

  /** 이야기 토막을 다 읽었다 (판 중이면 판이 가고, 판 끝이면 결과가 보인다) */
  ackStory(): boolean {
    const cur = S.story.peek();
    if (cur === null) return false;
    if (cur.at === 'end') {
      this.ports.meta.markStory(cur.id);
      S.story.value = null;
      return true;
    }
    return this.act(() => {
      const id = this.run.storyId;
      const ok = this.run.ackStory();
      if (ok && id !== null) this.ports.meta.markStory(id);
      return ok;
    });
  }

  /** 우두머리 등장 쪽지를 닫는다 (시간이 다 되면 저절로) */
  skipBossIntro(): void {
    if (S.bossIntro.peek() === null) return;
    this.bossLeft = 0;
    S.bossIntro.value = null;
    if (this.solo()) this.awaitIntent = true;
    this.syncInput();
  }

  /** 지금 사건을 고르지 않고 지나갈 수 있는가 (엽전이 모자라 고를 말이 하나도 없을 때) */
  canLeaveEvent(): boolean {
    const o = this.run.offer;
    if (o === null || o.kind !== 'event') return false;
    if (o.resolved !== null) return true;
    // 판 진행 층이 말마다 고를 수 있는지(엽전 · 쥔 패)를 적어 준다
    if (o.open !== undefined) return !o.open.some((ok) => ok);
    const coins = this.player?.coins ?? 0;
    return !eventChoices(o.eventId).some((cost) => cost <= coins);
  }

  pause(): boolean {
    if (this.closed || this.crashed || this.run.phase === 'ended' || S.paused.peek()) return false;
    S.paused.value = true;
    this.ports.audio?.duck(0.55, 0.8);
    this.syncInput();
    return true;
  }

  resume(): boolean {
    if (!S.paused.peek()) return false;
    S.paused.value = false;
    this.syncInput();
    return true;
  }

  /** 판을 그만둔다: 진 판으로 끝나고 결과가 뜬다 (묻는 일은 덧판이 askConfirm 으로 먼저 한다) */
  giveUp(): void {
    if (this.closed || this.run.phase === 'ended') return;
    S.paused.value = false;
    this.act(() => {
      this.run.abandon();
      return true;
    });
  }

  dismissGuide(all = false): void {
    this.guide.dismiss(all);
  }

  /** 판의 신호를 처음부터 다시 채운다 (지금 판이 될 때, 바깥에서 run 을 직접 움직였을 때: 함께하기, 개발 도구) */
  refresh(): void {
    if (this.closed) return;
    this.hudKey = '';
    try {
      this.sync();
    } catch (err) {
      this.fail(err, 'action');
    }
  }

  /** 틱·그림·덧판이 던졌다: 세우고 쪽지를 띄운다. 이어하기 저장은 그대로 둔다 */
  fail(err: unknown, where: string): void {
    if (this.crashed) return;
    this.crashed = true;
    console.error(`[첫닭] ${where} 에서 멈췄다`, err);
    S.crash.value = { message: firstLine(err), where };
    S.paused.value = false;
    this.ports.input?.setEnabled(false);
    this.inputOn = false;
  }

  /** 판을 닫는다 (굴로, 다시 하기, 고장 뒤). 신호는 부르는 쪽이 비운다 */
  close(): void {
    if (this.closed) return;
    this.flushSeen();
    this.guide.dismiss(false);
    this.closed = true;
    this.ports.input?.setEnabled(false);
    this.ports.input?.setTouchHints({ canInteract: false, dashReady: 1, skillReady: 1 });
  }

  // ── Run 의 훅 (linkRunHooks 가 부른다) ─────────────────────────────────────

  /** @internal */
  onRunPhase(): void {
    this.refresh();
  }

  /** @internal */
  onBossIntro(bossId: string): void {
    const def = Bosses.find(bossId);
    this.see(bossId);
    if (!def) return;
    S.bossIntro.value = { bossId, name: def.name, title: def.title, lines: def.intro.slice(0, 2), seconds: BOSS_INTRO_SECONDS };
    this.bossLeft = BOSS_INTRO_SECONDS;
    this.ports.audio?.duck(0.4, BOSS_INTRO_SECONDS);
  }

  /** @internal */
  onSaved(): void {
    this.autosave();
  }

  /** @internal */
  onEnded(result: RunResult): void {
    this.finish(result);
  }

  // ── 안쪽 ──────────────────────────────────────────────────────────────────

  private act(fn: () => boolean): boolean {
    if (this.closed || this.crashed) return false;
    try {
      const ok = fn();
      this.sync();
      return ok;
    } catch (err) {
      this.fail(err, 'action');
      return false;
    }
  }

  private collectInputs(): Array<InputFrame | null> {
    const frames = this.frames;
    const w = this.run.world;
    frames.length = 0;
    for (const p of w.players) frames[p.slot] = null;
    if (this.source) {
      this.source(w, frames);
      return frames;
    }
    const input = this.ports.input;
    for (const p of w.players) {
      if (!p.local) continue;
      if (!input) {
        frames[p.slot] = EMPTY_INPUT;
        continue;
      }
      aimContext(w, p, this.ports.view?.screen() ?? null, this.aim);
      frames[p.slot] = input.sample(this.aim);
    }
    return frames;
  }

  /**
   * 이 기기의 사람 하나가 하는 판인가. 함께하기의 판은 남을 세워 둘 수 없고,
   * 봇·개발 도구가 조작을 대는 판(setInputSource)에는 기다릴 몸짓이 없다.
   */
  private solo(): boolean {
    return !this.coop && this.source === null && this.run.world.players.length <= 1;
  }

  /** 이번 틱의 조작에 밤손님의 몸짓이 있는가 (알아서 쏘기를 켰으면 쏘기는 몸짓으로 치지 않는다) */
  private intentIn(frames: ReadonlyArray<InputFrame | null>): boolean {
    const autoFire = this.ports.meta.save.peek().settings.autoFire;
    for (const f of frames) {
      if (!f) continue;
      if (f.mx * f.mx + f.my * f.my > 0.04 || f.dash || f.skill || f.interact || (f.fire && !autoFire)) return true;
    }
    return false;
  }

  private drainFx(): void {
    const w = this.run.world;
    const list = w.fx;
    if (list.length === 0) return;
    try {
      this.ports.view?.fx(list, w);
    } finally {
      const audio = this.ports.audio;
      const me = this.player?.slot ?? 0;
      for (let i = 0; i < list.length; i++) {
        const ev = list[i]!;
        audio?.playFx(ev);
        switch (ev.kind) {
          case 'bossDeath':
            this.ports.view?.slow(BOSS_SLOW.factor, BOSS_SLOW.seconds);
            this.ports.input?.vibrate(0.8, 380);
            break;
          case 'hurt':
            if (ev.id === me) this.ports.input?.vibrate(0.45, 110);
            break;
          case 'crowRelease':
            this.ports.input?.vibrate(0.6, 240);
            break;
        }
      }
      list.length = 0;
    }
  }

  /** 판의 지금을 신호로 옮긴다 */
  private sync(): void {
    const run = this.run;
    const p = run.phase;
    const was = this.lastPhase;
    this.lastPhase = p;
    S.phase.value = p;

    // 새 싸움 (같은 싸움에서 고르기를 마치고 돌아온 것은 아니다)
    if (p === 'combat' && run.world.spec !== this.lastSpec) {
      this.lastSpec = run.world.spec;
      this.fightBegan();
    }

    // 고를 것
    const o = run.offer;
    if (o !== this.lastOffer) {
      this.lastOffer = o;
      if (o !== null) {
        S.offerKey.value = S.offerKey.peek() + 1;
        this.seeOffer(o);
      }
    }
    S.offer.value = o === null ? null : copy(o);
    S.offerSlot.value = run.offerSlot;
    S.waitingOn.value = run.waitingOn.slice();

    // 지도
    if (p === 'map' || S.map.peek() === null || S.map.peek()!.act !== run.map.act) S.map.value = this.mapView();

    // 이야기 (판 중)
    if (p === 'story') {
      const id = run.storyId;
      const def = id !== null ? Stories.find(id) : undefined;
      // 토막이 아닌 이야기꾼의 줄(어미 길목의 두 줄 따위)은 판 진행 층이 OMEN_LINES 로 준다
      const lines = def ? def.lines.slice() : id !== null ? (OMEN_LINES[id]?.slice() ?? []) : [];
      S.story.value = id !== null ? { id, lines, at: 'run' } : null;
    } else if (S.story.peek()?.at === 'run') {
      S.story.value = null;
    }

    if (p === 'map') {
      this.autosave();
      this.flushSeen();
    }
    if (p !== was) this.updateMusic(0);
    this.publishHud();
    this.syncInput();
  }

  private fightBegan(): void {
    const w = this.run.world;
    this.fightTime = 0;
    const biome = Biomes.find(this.run.biomeId) ?? Biomes.find(w.arena.biomeId) ?? null;
    const looks: ChickenLook[] = [];
    const seenLook = new Set<string>();
    const add = (id: string): void => {
      const def = Enemies.find(id);
      if (!def || seenLook.has(id)) return;
      seenLook.add(id);
      looks.push(def.look);
    };
    if (biome) {
      for (const s of biome.spawns) add(s.enemy);
      for (const id of biome.elites) add(id);
    }
    const spec = w.spec;
    if (spec?.eliteId) add(spec.eliteId);
    if (spec?.bossId) {
      const boss = Bosses.find(spec.bossId);
      if (boss) looks.push(boss.look);
    }
    this.ports.view?.fightBegan(w, biome, looks);
    this.guide.fightStarted(this.player);
    this.awaitIntent = this.solo() && this.guide.enabled;
  }

  private mapView(): MapView {
    const run = this.run;
    return {
      act: run.map.act,
      biomeId: run.biomeId,
      nodes: copy(run.map.nodes),
      at: run.map.at,
      choices: run.choices().map((n) => n.id),
      mode: run.config.mode,
      depth: run.config.depth,
      steps: run.depth,
      scout: run.scout,
    };
  }

  private buildView(p: Player): BuildView {
    return {
      charId: p.charId,
      weapon: { id: p.weapon.defId, level: p.weapon.level, awakened: p.weapon.awakened },
      skills: p.skills.map((s) => ({ id: s.defId, level: s.level, awakened: s.awakened })),
      cards: p.cards.map((c) => ({ id: c.defId, stacks: c.stacks })),
      sets: p.sets.slice(),
      notes: this.run.notesOf(p.slot).slice(),
    };
  }

  private publishHud(): void {
    const p = this.player;
    if (!p) return;
    const run = this.run;
    const hp = Math.max(0, Math.ceil(p.hp));
    const time = Math.floor(run.time * 10) / 10;
    const build = this.buildView(p);
    const key = [
      time,
      run.act,
      run.depth,
      run.level,
      Math.floor(run.xp),
      run.xpNext,
      hp,
      Math.round(p.maxHp),
      p.coins,
      run.kills,
      build.weapon.level,
      build.weapon.awakened ? 1 : 0,
      build.skills.map((s) => `${s.id}${s.level}${s.awakened ? '*' : ''}`).join(','),
      build.cards.map((c) => `${c.id}${c.stacks}`).join(','),
      build.sets.join(','),
      build.notes.length,
    ].join('|');
    if (key === this.hudKey) return;
    this.hudKey = key;
    const tick: HudTick = {
      time,
      act: run.act,
      steps: run.depth,
      level: run.level,
      xp: Math.floor(run.xp),
      xpNext: run.xpNext,
      hp,
      maxHp: Math.round(p.maxHp),
      coins: p.coins,
      kills: run.kills,
      slot: p.slot,
      build,
    };
    S.hudTick.value = tick;
  }

  private syncInput(): void {
    const on =
      !this.closed &&
      !this.crashed &&
      this.run.phase === 'combat' &&
      !S.paused.peek() &&
      S.bossIntro.peek() === null &&
      S.crash.peek() === null;
    if (on === this.inputOn) return;
    this.inputOn = on;
    this.ports.input?.setEnabled(on);
  }

  private touchHints(): void {
    const input = this.ports.input;
    const p = this.player;
    if (!input || !p || this.run.phase !== 'combat') return;
    const dash = p.dashCharges > 0 ? 1 : Math.max(0, Math.min(1, p.dashRecharge));
    const skill = p.activeMaxCd > 0 ? Math.max(0, Math.min(1, 1 - p.activeCd / p.activeMaxCd)) : 1;
    let near = false;
    for (const o of this.run.world.players) {
      if (o === p || !o.downed) continue;
      if (Math.hypot(o.x - p.x, o.y - p.y) < 120) near = true;
    }
    const key = `${Math.round(dash * 20)}|${Math.round(skill * 20)}|${near ? 1 : 0}`;
    if (key === this.touchKey) return;
    this.touchKey = key;
    input.setTouchHints({ dashReady: dash, skillReady: skill, canInteract: near });
  }

  private updateMusic(dt: number): void {
    const run = this.run;
    const w = run.world;
    const p = this.player;
    const spec = w.spec;
    const bossId = spec?.kind === 'boss' ? spec.bossId : undefined;
    const biome = Biomes.find(run.biomeId);
    let live = 0;
    for (const e of w.enemies) if (!e.dead) live++;
    this.music.update(
      {
        phase: run.phase,
        won: run.result?.won === true,
        boss: bossId !== undefined && run.phase !== 'ended',
        theme: bossId !== undefined ? (Bosses.find(bossId)?.theme ?? 0) : 0,
        jangdan: biome?.jangdan ?? 0,
        live,
        hp: p && p.maxHp > 0 ? p.hp / p.maxHp : 1,
        dawn: w.combat.dawn,
      },
      dt,
    );
    // 고르기·멈춤 동안은 음악을 낮춰 둔다 (짧게 걸고 계속 다시 건다)
    if (run.phase === 'levelup' || S.paused.peek()) this.ports.audio?.duck(0.5, MUSIC_EVERY * 2.5);
  }

  private autosave(): void {
    const run = this.run;
    if (run.phase !== 'map' || this.coop) return;
    const key = `${run.act}:${run.map.at}:${run.depth}`;
    if (key === this.savedKey) return;
    this.savedKey = key;
    const saved: SavedRun = { v: RUN_SAVE_VERSION, config: run.config, state: run.serialize(), savedAt: Date.now() };
    this.ports.meta.saveRun(saved);
  }

  private finish(result: RunResult): void {
    const meta = this.ports.meta;
    this.guide.runEnded();
    this.flushSeen();
    meta.saveRun(null);
    const xpBefore = meta.save.peek().account.xp;
    const rewards = meta.applyRunResult(result, this.run.config);
    const gains: string[] = [];
    for (let lv = rewards.levelBefore + 1; lv <= rewards.levelAfter; lv++) gains.push(...meta.accountGainLines(lv));
    const counters = meta.save.value.counters;
    const when = result.won ? `win:${counters.wins ?? 1}` : `dawn:${counters.dawns ?? 1}`;
    const storyId = storyDue(when, (id) => meta.storySeen(id));
    S.results.value = {
      won: result.won,
      result: copy(result),
      rewards: copy(rewards),
      gains,
      mode: this.run.config.mode,
      depth: this.run.config.depth,
      storyId,
      seed: this.run.config.seed,
      accountXpBefore: xpBefore,
    };
    const def = storyId !== null ? Stories.find(storyId) : undefined;
    S.story.value = storyId !== null && def ? { id: storyId, lines: def.lines.slice(), at: 'end' } : null;
    S.bossIntro.value = null;
    this.bossLeft = 0;
    S.paused.value = false;
  }

  /** 싸움 중 만난 닭을 모은다 */
  private watchSeen(): void {
    if (this.run.phase !== 'combat') return;
    for (const e of this.run.world.enemies) {
      if (e.spawnT > 0 || e.dead) continue;
      if (e.boss !== null) this.see(e.boss.defId);
      else this.see(e.defId);
    }
  }

  private seeOffer(o: Offer): void {
    if (o.kind === 'levelup' || o.kind === 'reward') {
      for (const opt of o.options) if (opt.kind === 'card' || opt.kind === 'skill' || opt.kind === 'weaponSwap') this.see(opt.id);
    } else if (o.kind === 'shop') {
      for (const it of o.items) if (it.option.kind === 'card' || it.option.kind === 'skill') this.see(it.option.id);
    }
  }

  private see(...ids: string[]): void {
    for (const id of ids) if (id && !this.seenSent.has(id)) this.seen.add(id);
  }

  private flushSeen(): void {
    const p = this.player;
    if (p) this.see(...p.sets);
    if (this.seen.size === 0) return;
    const ids = [...this.seen];
    this.seen.clear();
    for (const id of ids) this.seenSent.add(id);
    this.ports.meta.markSeen(ids);
  }

  private drivePilot(dt: number): void {
    const p = this.run.phase;
    const waiting = p === 'map' || p === 'levelup' || p === 'offer' || p === 'story';
    if (S.bossIntro.peek() !== null) {
      this.pilotClock += dt;
      if (this.pilotClock >= this.pilotDelay) {
        this.pilotClock = 0;
        this.skipBossIntro();
      }
      return;
    }
    if (!waiting || S.paused.peek()) {
      this.pilotClock = 0;
      return;
    }
    this.pilotClock += dt;
    if (this.pilotClock < this.pilotDelay) return;
    this.pilotClock = 0;
    if (p === 'story') this.ackStory();
    else this.act(() => pilotStep(this.run));
  }

  private guideText(id: GuideId): string {
    const settings = this.ports.meta.save.value.settings;
    const device = this.ports.input?.device.peek() ?? 'keyboard';
    const keys = settings.keys;
    const key = (action: keyof typeof keys): string => shortKey(keys[action]?.[0] ?? '');
    switch (id) {
      case 'move': {
        if (device !== 'keyboard') return t(`core.guide.move.${device}`);
        const four = [key('up'), key('left'), key('down'), key('right')];
        return t('core.guide.move.keyboard', { keys: four.every((k) => k.length === 1) ? four.join('') : four.join(' ') });
      }
      case 'shoot':
        if (settings.autoAim && settings.autoFire) return t('core.guide.shoot.auto');
        if (device === 'gamepad') return t('core.guide.shoot.gamepad', { fire: 'RT' });
        return t(`core.guide.shoot.${device}`);
      case 'dash':
        if (device === 'gamepad') return t('core.guide.dash.gamepad', { key: 'LT' });
        if (device === 'touch') return t('core.guide.dash.touch');
        return t('core.guide.dash.keyboard', { key: key('dash') });
      case 'leader':
        return t('core.guide.leader');
      case 'crow':
        return t('core.guide.crow');
      case 'pick':
        if (device === 'gamepad') return t('core.guide.pick.gamepad', { ok: 'A' });
        return t(`core.guide.pick.${device}`);
    }
  }
}

// ── 지금 판 (덧판이 부르는 문) ───────────────────────────────────────────────

let current: RunSession | null = null;
let ports: SessionPorts | null = null;
/** 지금 판 (신호). 개발 도구·함께하기가 판이 바뀌는 것을 듣는다 */
export const activeSession = signal<RunSession | null>(null);
let onChange: ((s: RunSession | null) => void) | null = null;

/** 게임 호스트가 한 번 부른다: 판을 만들 때 쓸 그림·소리·입력·굴, 그리고 판이 바뀔 때 알려 줄 곳 */
export function configureSessions(p: SessionPorts, changed?: (s: RunSession | null) => void): void {
  ports = p;
  onChange = changed ?? null;
}

export function currentSession(): RunSession | null {
  return current;
}

/** 이미 만든 세션을 지금 판으로 삼는다 (함께하기가 손님 판을 세울 때 등) */
export function adoptSession(s: RunSession): void {
  if (current && current !== s) current.close();
  S.clearRunSignals();
  S.crash.value = null;
  current = s;
  s.refresh();
  screen.value = 'run';
  activeSession.value = s;
  onChange?.(s);
}

function needPorts(): SessionPorts {
  if (!ports) throw new Error('[game] configureSessions 를 먼저 불러야 한다');
  return ports;
}

/** 판을 만들 때 쓰는 그림 · 소리 · 입력 · 굴 (함께하기가 제 판을 세울 때). configureSessions 전이면 던진다 */
export function sessionPorts(): SessionPorts {
  return needPorts();
}

/** 새 판을 연다. 실패하면 알림을 띄우고 null */
export function openRun(opts: StartOptions): RunSession | null {
  const p = needPorts();
  try {
    const config = p.meta.buildRunConfig({ ...opts, weaponId: opts.weaponId ?? null, name: p.meta.save.value.settings.nickname });
    const link = linkRunHooks(p.meta);
    const run = Run.create(config, link.hooks);
    const s = new RunSession(run, p, { link, start: opts });
    adoptSession(s);
    return s;
  } catch (err) {
    console.error('[첫닭] 판을 열지 못했다', err);
    S.notify(t('core.toast.startFailed'));
    return null;
  }
}

/** 굴에 남은 이어하기로 판을 연다. 깨진 저장은 치우고 알린다 */
export function resumeRun(): RunSession | null {
  const p = needPorts();
  const saved = p.meta.savedRun();
  if (saved === null) {
    S.notify(t('core.toast.resumeNone'));
    return null;
  }
  try {
    const link = linkRunHooks(p.meta);
    const run = Run.restore(saved.state, link.hooks);
    const s = new RunSession(run, p, { link });
    adoptSession(s);
    return s;
  } catch (err) {
    console.warn('[첫닭] 이어할 판이 깨져 있다', err);
    p.meta.saveRun(null);
    S.notify(t('core.toast.resumeBroken'));
    return null;
  }
}

/** 지금 판을 닫고 판 안 신호를 비운다. to 가 있으면 그 화면으로 */
export function closeRun(to: 'hub' | 'title' | null = 'hub'): void {
  const s = current;
  current = null;
  s?.close();
  S.clearRunSignals();
  S.crash.value = null;
  activeSession.value = null;
  if (to) screen.value = to;
  onChange?.(null);
}

/**
 * 덧판이 부르는 메서드. 지금 판이 없으면 아무 일도 하지 않고 false.
 * 고르기: choose · reroll · banish · skipOffer / 장터: buy · reroll · leaveOffer / 사건: eventChoose · eventDone · leaveOffer
 * 쉼터: restChoose · leaveOffer / 지도: pickNode / 이야기: ackStory / 우두머리 쪽지: skipBossIntro
 * 멈춤: pause · resume · togglePause · giveUp / 결과: again · toHub / 안내: dismissGuide / 고장: toHub
 */
export const session = {
  choose: (i: number): boolean => current?.choose(i) ?? false,
  reroll: (): boolean => current?.reroll() ?? false,
  banish: (i: number): boolean => current?.banish(i) ?? false,
  skipOffer: (): boolean => current?.skipOffer() ?? false,
  buy: (i: number, cardId?: string): boolean => current?.buy(i, cardId) ?? false,
  leaveOffer: (): boolean => current?.leaveOffer() ?? false,
  eventChoose: (i: number): boolean => current?.eventChoose(i) ?? false,
  eventDone: (): boolean => current?.eventDone() ?? false,
  restChoose: (k: 'heal' | 'train'): boolean => current?.restChoose(k) ?? false,
  pickNode: (id: number): boolean => current?.pickNode(id) ?? false,
  ackStory: (): boolean => current?.ackStory() ?? false,
  skipBossIntro: (): void => current?.skipBossIntro(),
  canLeaveEvent: (): boolean => current?.canLeaveEvent() ?? false,
  pause: (): boolean => current?.pause() ?? false,
  resume: (): boolean => current?.resume() ?? false,
  togglePause: (): boolean => (S.paused.peek() ? (current?.resume() ?? false) : (current?.pause() ?? false)),
  giveUp: (): void => current?.giveUp(),
  dismissGuide: (all?: boolean): void => current?.dismissGuide(all),
  /** 같은 밤손님·연장·깊이·변덕으로 새 판 (오늘 밤은 같은 씨앗, 그 밖은 새 씨앗) */
  again: (): void => {
    const opts = current?.start;
    closeRun(null);
    if (!opts) {
      screen.value = 'hub';
      return;
    }
    const next = openRun({ ...opts, seed: opts.mode === 'daily' ? opts.seed : undefined });
    if (next === null) screen.value = 'hub';
  },
  /** 굴로 돌아간다 */
  toHub: (): void => closeRun('hub'),
};

export type SessionApi = typeof session;

// ── 도우미 ──────────────────────────────────────────────────────────────────

/** 깊은 복사 (신호에 넣을 값: 엔진의 객체를 덧판이 쥐지 않게) */
function copy<T>(v: T): T {
  return typeof structuredClone === 'function' ? structuredClone(v) : (JSON.parse(JSON.stringify(v)) as T);
}

function startOf(run: Run): StartOptions {
  const c = run.config;
  const me = c.players.find((p) => p.local) ?? c.players[0]!;
  return { charId: me.charId, weaponId: me.weaponId ?? null, depth: c.depth, whims: c.whims.slice(), mode: c.mode, seed: c.mode === 'daily' ? c.seed : undefined };
}

function firstLine(err: unknown): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const line = raw.split('\n')[0]!.trim();
  return line.length > 0 ? line.slice(0, 120) : t('core.crash.unknown');
}

/** 사건의 말마다 드는 엽전 */
function eventChoices(eventId: string): number[] {
  const def = Events.find(eventId);
  return def ? def.choices.map((c) => c.cost ?? 0) : [];
}

/** 키 이름을 짧게 (안내 한 줄에 넣는다): 'KeyW' → 'W', 'Space' → 'Space' */
function shortKey(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return keyLabel(code);
}

let keyLabel: (code: string) => string = (code) => code;
/** 화면 틀의 키 이름 붙이기를 꽂는다 (게임 호스트가 KeyCap 의 keyName 을 넘긴다) */
export function provideKeyLabel(fn: (code: string) => string): void {
  keyLabel = fn;
}
