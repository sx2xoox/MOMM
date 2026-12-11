/**
 * 한 프로세스 안의 함께하기: 가짜 방(LoopbackRoom) 위에 방장 하나와 손님들을 세우고, 손으로 미는 시계로 함께 돌린다.
 * 기기마다 RunSession 이 하는 일(틱 앞뒤, 고르기)을 봇과 pilotStep 이 대신 한다.
 */
import '@/content';
import type { InputFrame } from '@/input/types';
import { CoopGuest, CoopHost, continueSolo, type Handoff } from '@/net/coop';
import { LoopbackRoom, ManualScheduler, type LoopbackTransport } from '@/net/transport';
import { Characters } from '@/sim/registry';
import { pilotStep, type Run } from '@/sim/run';
import type { KillEvent, RunConfig } from '@/sim/types';
import { botInputs } from '../../tools/bot/bot';

export const TICK_MS = 1000 / 60;

export interface Machine {
  slot: number;
  coop: CoopHost | CoopGuest;
  transport: LoopbackTransport;
  frames: Array<InputFrame | null>;
  /** 방장이 나가 혼자 이어 가는 판 */
  solo: Run | null;
  handoff: Handoff | null;
  phases: string[];
  ended: boolean;
  /** 판의 처치 훅으로 받은 것 (방장: 모두의 처치, 손님: 받아 적은 처치) */
  kills: Array<{ ev: KillEvent; slot: number }>;
}

export interface RigOptions {
  players: number;
  latencyMs?: number;
  jitterMs?: number;
  seed?: string;
  depth?: number;
  /** 봇의 조심성 (0..1) */
  care?: number;
  /** 판의 설정을 손본다 (모든 기기에 같게) */
  tune?(config: RunConfig): void;
  /** 이 기기는 싸움 밖에서 고르지 않는다 (손을 놓은 사람) */
  afk?(m: Machine): boolean;
  /** 싸움 한 틱 뒤, 편지를 보내기 전 (재기용) */
  onStep?(m: Machine): void;
  /** [방장] 지도에서 이 길목을 고른다 (null 이면 pilotStep) */
  chooseNode?(run: Run): number | null;
}

export interface Rig {
  scheduler: ManualScheduler;
  room: LoopbackRoom;
  machines: Machine[];
  ticks: number;
  /** 봇이 조작한다 (false 면 모두 가만히 선다) */
  bots: boolean;
  /** 한 틱 (모든 기기) */
  tick(): void;
  /** cond 가 참이 될 때까지 (최대 limit 틱). 참이 됐으면 true */
  until(cond: () => boolean, limit: number): boolean;
  run(m: Machine): Run;
}

export function freeChars(): string[] {
  return Characters.all()
    .filter((c) => c.unlock === undefined)
    .map((c) => c.id);
}

export function makeRig(o: RigOptions): Rig {
  const scheduler = new ManualScheduler();
  const room = new LoopbackRoom({ latencyMs: o.latencyMs ?? 0, jitterMs: o.jitterMs ?? 0, scheduler, seed: 7 });
  const transports = Array.from({ length: o.players }, () => room.connect());
  // 들어옴 알림이 닿게
  scheduler.advance((o.latencyMs ?? 0) + (o.jitterMs ?? 0) + 1);
  const peers = transports.map((t) => t.selfId);
  const chars = freeChars();
  const base: RunConfig = {
    seed: o.seed ?? 'coop-rig',
    mode: 'story',
    depth: o.depth ?? 0,
    whims: [],
    players: transports.map((_, slot) => ({ slot, name: `손님${slot + 1}`, charId: chars[slot % chars.length], local: false })),
    metaMods: transports.map(() => []),
    perks: transports.map(() => []),
    unlocked: [],
  };
  o.tune?.(base);
  const machines: Machine[] = transports.map((transport, slot) => {
    const config: RunConfig = JSON.parse(JSON.stringify(base)) as RunConfig;
    config.players[slot].local = true;
    const m = { slot, transport, frames: [], solo: null, handoff: null, phases: [], ended: false, kills: [] } as unknown as Machine;
    const hooks = {
      phase: (p: string) => {
        if (m.phases[m.phases.length - 1] !== p) m.phases.push(p);
      },
      ended: () => {
        m.ended = true;
      },
      seenStory: () => true,
    };
    const opts = {
      transport,
      config,
      peers,
      hooks,
      clock: () => scheduler.now(),
      events: {
        hostLeft: (h: Handoff) => {
          m.handoff = h;
          m.solo = continueSolo(h, { seenStory: () => true });
        },
      },
    };
    m.coop = slot === 0 ? new CoopHost(opts) : new CoopGuest(opts);
    // 판의 처치 훅을 엿본다 (월드의 훅을 감싼다)
    const w = m.coop.run.world;
    const kill = w.hooks.kill;
    (w.hooks as { kill: typeof kill }).kill = (ev, s) => {
      m.kills.push({ ev, slot: s });
      kill(ev, s);
    };
    return m;
  });
  const care = o.care ?? 0.9;

  const rig: Rig = {
    scheduler,
    room,
    machines,
    ticks: 0,
    bots: true,
    run: (m) => m.solo ?? m.coop.run,
    tick() {
      for (const m of machines) {
        if (m.solo !== null) {
          stepSolo(m.solo, m.frames, care);
          continue;
        }
        const coop = m.coop;
        if (coop.isClosed) continue;
        coop.update();
        const run = coop.run;
        if (run.phase === 'combat') {
          coop.beforeTick();
          if (rig.bots) botInputs(run.world, m.frames, care);
          else m.frames.length = 0;
          run.step(m.frames);
          o.onStep?.(m);
          coop.afterTick();
          run.world.fx.length = 0;
        } else if (run.phase !== 'ended') {
          // 손님은 지도에서 고르지 않는다 (방장의 길목을 기다린다)
          if (o.afk?.(m) === true) {
            /* 손을 놓았다 */
          } else if (run.phase === 'map' && coop instanceof CoopHost && o.chooseNode) {
            const id = o.chooseNode(run);
            if (id === null) pilotStep(run);
            else run.pickNode(id);
          } else if (!(coop instanceof CoopGuest && run.phase === 'map')) pilotStep(run);
        }
      }
      rig.ticks++;
      scheduler.advance(TICK_MS);
    },
    until(cond, limit) {
      for (let i = 0; i < limit; i++) {
        if (cond()) return true;
        rig.tick();
      }
      return cond();
    },
  };
  return rig;
}

function stepSolo(run: Run, frames: Array<InputFrame | null>, care: number): void {
  if (run.phase === 'combat') {
    botInputs(run.world, frames, care);
    run.step(frames);
    run.world.fx.length = 0;
  } else if (run.phase !== 'ended') {
    pilotStep(run);
  }
}
