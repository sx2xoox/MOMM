/**
 * 연출 이벤트(FxEvent) → 소리.
 * FX_SOUND 가 기본 짝이다. 몇몇은 이벤트의 숫자를 보고 소리를 고르거나 크기·높이를 바꾼다.
 */
import type { FxEvent } from '@/sim/types';

/**
 * CORE_FX 이름마다의 소리. null 은 일부러 조용한 것이다
 * (그림만 있는 연출이거나, 소리를 다른 이벤트가 낸다).
 */
export const FX_SOUND: Record<string, string | null> = {
  muzzle: null, // 발사음은 'sfx' 이벤트가 연장 이름으로 낸다
  hit: 'hit_soft', // 요즘 피해에 견주어 유난히 크면 hit_hard
  crit: 'crit',
  kill: 'kill',
  killBig: 'kill_big',
  explode: 'explode', // 반지름에 따라 explode_small / explode_big
  wallHit: 'wall_hit',
  dash: 'dash',
  dashEnd: null,
  hurt: 'hurt',
  heal: 'heal',
  shieldBreak: 'shield_break',
  downed: 'downed',
  revive: 'revive',
  pickupXp: 'pickup_grain', // 연달아 주우면 음이 올라간다
  pickupCoin: 'pickup_coin',
  pickupItem: 'pickup_item', // str: heal → 홍시, magnet → 엿, bomb → 폭죽
  levelUp: 'levelup',
  spawnPoof: 'spawn', // 엔진이 가끔 닭 소리(삐약·꼬꼬·꼬꼬댁)를 덧붙인다
  leaderDown: 'leader_down',
  promote: 'promote',
  crowCharge: 'crow_charge', // n 에 모으는 시간(초)을 주면 그 길이에 맞춰 늘이거나 줄인다
  crowRelease: 'crow_full',
  crowCut: 'crow_cut',
  statusBurn: 'status_burn',
  statusFrost: 'status_frost',
  statusFreeze: 'status_freeze',
  statusShock: 'status_shock',
  statusPoison: 'status_poison',
  statusCurse: 'status_curse',
  resist: 'status_resist', // 우두머리·정예가 기절·빙결을 버텼다
  chain: 'chain',
  propBreak: 'prop_break',
  chest: 'chest',
  bossIntro: 'boss_intro',
  bossPhase: 'boss_phase',
  bossDeath: 'boss_down',
  objective: 'objective',
  text: null,
  shake: null,
  flash: null,
  feathers: null,
  shell: 'egg_crack',
  dust: null,
  ring: null,
  slash: 'swish',
  beam: null,
  spark: null,
  ink: null,
  ember: null,
  snow: null,
  leaf: null,
  sfx: null, // str 이 소리 이름이다
};

/** 줍는 것의 종류(pickupItem 의 str) → 소리 */
export const ITEM_SOUND: Record<string, string> = {
  heal: 'pickup_persimmon',
  magnet: 'pickup_yeot',
  bomb: 'pickup_firecracker',
};

/** 화면 소리 이름(src/ui/sound.ts 의 UiSound) → 소리 */
export const UI_SOUND: Record<string, string> = {
  tap: 'ui_ok',
  stamp: 'ui_stamp',
  page: 'ui_page',
  toggle: 'ui_toggle',
  deny: 'ui_deny',
  focus: 'ui_move',
};

/** 이름 없는 연장의 발사음 */
export const DEFAULT_SHOT = 'shot';

export interface FxPlay {
  name: string;
  vol: number;
  pitch: number;
}

/** 낟알을 연달아 주울 때 올라가는 음계(평조: 솔 라 도 레 미). 반음 수 */
export const GRAIN_LADDER = [0, 2, 5, 7, 9, 12, 14, 17, 19, 21, 24];
/** 이 시간 안에 또 주우면 한 음 올라간다(초) */
export const GRAIN_CHAIN = 0.45;

/** 연달아 주운 낟알의 계단을 센다 */
export class GrainLadder {
  private step = 0;
  private last = -1e9;

  /** t 에 낟알을 주웠다. 이번 음의 높이 배수를 돌려준다 */
  next(t: number): number {
    if (t - this.last > GRAIN_CHAIN || t < this.last) this.step = 0;
    else if (this.step < GRAIN_LADDER.length - 1) this.step++;
    this.last = t;
    return Math.pow(2, GRAIN_LADDER[this.step]! / 12);
  }
}

/**
 * 요즘 피해의 크기를 기억해 '큰 한 방'을 가린다.
 * 밤이 깊어질수록 피해 숫자가 자라므로, 정해 둔 숫자가 아니라 요즘 평균에 견준다.
 */
export class HitScale {
  private avg = 10;

  /** 피해 n 이 요즘 평균의 몇 배인가. 부를 때마다 평균이 조금 따라간다 */
  weigh(n: number): number {
    if (!(n > 0)) return 1;
    const ratio = n / this.avg;
    this.avg += (n - this.avg) * 0.03;
    return ratio;
  }
}

/** 이 배수부터 큰 한 방 */
export const HARD_HIT = 2.2;

/** 연출을 소리로 옮길 때 기억해 두는 것들 */
export class FxMemory {
  readonly grain = new GrainLadder();
  readonly hits = new HitScale();
}

/** crow_charge 의 길이(초). 모으는 시간을 알면 여기에 맞춰 늘이거나 줄인다 */
export const CROW_CHARGE_SECONDS = 2;

/** 등장한 닭이 낼 소리. s = 닭의 크기 */
export function spawnVoice(s: number): string {
  return s < 0.75 ? 'cheep' : s < 1.6 ? 'cluck' : 'bawk_big';
}

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/**
 * 이벤트 하나를 어떤 소리로, 얼마나 크게, 어떤 높이로 낼지 정한다. 소리가 없으면 null.
 * known 은 그 이름의 소리가 등록돼 있는지 묻는 함수, memory 는 기억(낟알 계단·요즘 피해), t 는 지금 시각(초).
 */
export function fxToPlay(ev: FxEvent, known: (name: string) => boolean, memory: FxMemory, t: number): FxPlay | null {
  const kind = ev.kind;
  if (kind === 'sfx') {
    const name = ev.str;
    if (!name) return null;
    if (known(name)) return { name, vol: 1, pitch: 1 };
    // 발사음은 쏜 밤손님의 자리(id)가 붙어 온다. 제 소리가 없는 연장은 기본 소리로
    return ev.id !== undefined ? { name: DEFAULT_SHOT, vol: 1, pitch: 1 } : null;
  }
  // 표에 직접 적힌 이름만 본다('toString' 같은 이름의 연출이 와도 조용하도록)
  const base = Object.hasOwn(FX_SOUND, kind) ? FX_SOUND[kind] : null;
  if (base === undefined || base === null) return null;
  switch (kind) {
    case 'hit': {
      // 큰 한 방은 묵직하게. n = 피해량
      const w = memory.hits.weigh(ev.n ?? 0);
      if (w >= HARD_HIT) return { name: 'hit_hard', vol: clamp(0.8 + w * 0.06, 0.8, 1.15), pitch: clamp(1.12 - w * 0.03, 0.82, 1.08) };
      return { name: base, vol: clamp(0.7 + w * 0.2, 0.75, 1.1), pitch: 1 };
    }
    case 'crit': {
      const w = memory.hits.weigh(ev.n ?? 0);
      return { name: base, vol: clamp(0.8 + w * 0.05, 0.85, 1.15), pitch: 1 };
    }
    case 'crowCharge': {
      const n = ev.n ?? 0;
      return { name: base, vol: 1, pitch: n > 0 ? clamp(CROW_CHARGE_SECONDS / n, 0.6, 1.6) : 1 };
    }
    case 'kill': {
      // s = 닭의 크기. 큰 닭은 낮게
      const s = ev.s ?? 1;
      return { name: base, vol: clamp(0.85 + (s - 1) * 0.25, 0.7, 1.15), pitch: clamp(1.15 - (s - 1) * 0.3, 0.75, 1.3) };
    }
    case 'explode': {
      // s = 반지름(월드 단위)
      const r = ev.s ?? 100;
      if (r < 80) return { name: 'explode_small', vol: 1, pitch: clamp(1.25 - r / 320, 0.95, 1.25) };
      if (r >= 200) return { name: 'explode_big', vol: 1, pitch: clamp(1.1 - (r - 200) / 1200, 0.85, 1.1) };
      return { name: base, vol: 1, pitch: clamp(1.15 - (r - 80) / 600, 0.92, 1.15) };
    }
    case 'pickupXp':
      return { name: base, vol: 1, pitch: memory.grain.next(t) };
    case 'pickupItem': {
      const item = ev.str && Object.hasOwn(ITEM_SOUND, ev.str) ? ITEM_SOUND[ev.str] : undefined;
      return { name: item ?? base, vol: 1, pitch: 1 };
    }
    case 'spawnPoof': {
      const s = ev.s ?? 1;
      return { name: base, vol: clamp(0.8 + (s - 1) * 0.2, 0.6, 1.2), pitch: clamp(1.1 - (s - 1) * 0.2, 0.7, 1.2) };
    }
    case 'slash': {
      // s = 반지름. 크게 휘두르면 낮고 크다
      const r = ev.s ?? 60;
      return { name: base, vol: clamp(0.6 + r / 200, 0.6, 1.2), pitch: clamp(1.3 - r / 250, 0.7, 1.3) };
    }
    default:
      return { name: base, vol: 1, pitch: 1 };
  }
}
