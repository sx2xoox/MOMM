/**
 * 판의 음악: 국면이 장면을, 싸움의 거셈이 층을 정한다. 장단은 그 경의 무대가, 우두머리 변주는 우두머리가 정한다.
 * 거셈은 살아 있는 닭 수, 밤손님의 남은 체력, 거짓 새벽 게이지로 잰다. 갑자기 뛰지 않게 천천히 따라간다.
 */
import type { MusicScene, MusicState } from '@/audio/api';
import type { RunPhase } from '@/sim/types';

export interface MusicInput {
  phase: RunPhase;
  won: boolean;
  /** 우두머리 싸움인가 */
  boss: boolean;
  /** 우두머리 음악 변주 0..3 */
  theme: number;
  /** 그 경의 장단 0..4 */
  jangdan: number;
  /** 살아 있는 닭 수 */
  live: number;
  /** 이 기기 밤손님의 체력 비율 0..1 */
  hp: number;
  /** 거짓 새벽 게이지 0..1 */
  dawn: number;
}

export function sceneOf(i: Pick<MusicInput, 'phase' | 'won' | 'boss'>): MusicScene {
  switch (i.phase) {
    case 'combat':
    case 'levelup':
      return i.boss ? 'boss' : 'combat';
    case 'ended':
      return i.won ? 'win' : 'dawn';
    default:
      return 'map';
  }
}

/** 싸움의 거셈 0..1 (다듬기 전) */
export function rawIntensity(i: Pick<MusicInput, 'live' | 'hp' | 'dawn' | 'boss'>): number {
  const crowd = Math.min(1, i.live / 70);
  const danger = Math.max(0, 0.6 - Math.max(0, Math.min(1, i.hp))) / 0.6;
  const base = i.boss ? 0.35 : 0.12;
  return Math.max(0, Math.min(1, base + crowd * 0.55 + danger * 0.25 + Math.max(0, Math.min(1, i.dawn)) * 0.3));
}

/** 음악 지휘: update 를 자주 불러도 된다. 바뀐 것이 있을 때만 audio.music 을 부른다 */
export class MusicDirector {
  private smooth = 0;
  private sent: MusicState | null = null;

  constructor(private readonly send: (s: MusicState) => void) {}

  /** dt = 지난 부름 뒤 흐른 시간(초) */
  update(i: MusicInput, dt: number): void {
    const scene = sceneOf(i);
    const target = scene === 'combat' || scene === 'boss' ? rawIntensity(i) : 0;
    // 오를 때는 2초, 내릴 때는 5초쯤에 걸쳐 따라간다
    const tau = target > this.smooth ? 2 : 5;
    this.smooth += (target - this.smooth) * (1 - Math.exp(-Math.max(0, dt) / tau));
    const intensity = Math.round(this.smooth * 20) / 20;
    const next: MusicState = { scene, intensity, jangdan: i.jangdan, theme: i.theme };
    const prev = this.sent;
    if (
      prev === null ||
      prev.scene !== next.scene ||
      prev.jangdan !== next.jangdan ||
      prev.theme !== next.theme ||
      Math.abs((prev.intensity ?? 0) - intensity) >= 0.05
    ) {
      this.sent = next;
      this.send(next);
    }
  }

  /** 새 판: 처음부터 */
  reset(): void {
    this.smooth = 0;
    this.sent = null;
  }

  get current(): MusicState | null {
    return this.sent;
  }
}
