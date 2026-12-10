/**
 * 닭 그림이 차지하는 자리. 캔버스를 쓰지 않는다.
 *
 * 여기 숫자는 어림이 아니라 잰 값이다: 기본 생김새를 동작마다 그려 불투명한 픽셀의 범위를 재고(갤러리 서버에서
 * 돌리는 측정 스크립트), 거기에 여유를 얹었다. 몸의 비율이나 장신구 크기를 바꾸면 다시 재야 한다 —
 * 모자라면 구운 그림이 잘리는데, 굽는 쪽(bake.ts)이 가장자리에 닿은 그림을 알아채고 넓혀서 다시 굽기는 한다.
 */
import type { Anim, AuraKind, BeakStyle, ChickenBody, ChickenExtraKind, ChickenLook, CombStyle, TailStyle } from '../../look';
import { kit } from '../kit';
import { spawnStyle } from './pose';
import { resolveLook } from './rc';

export interface Bounds {
  /** 원점(발) 기준 네모: 왼쪽·위·오른쪽·아래 (월드 단위) */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** [왼쪽, 오른쪽, 위, 아래] — size = 1, 오른쪽을 보는 기준, 전부 0 이상 */
type Reach = readonly [number, number, number, number];

/** 가만히 서 있을 때 */
const IDLE: Record<ChickenBody, Reach> = {
  hen: [0.73, 0.57, 1.19, 0.11],
  rooster: [0.98, 0.48, 1.21, 0.11],
  chick: [0.44, 0.55, 1.07, 0.09],
  egg: [0.38, 0.38, 1.11, 0.09],
  roast: [0.48, 0.4, 1.25, 0.07],
  bone: [0.69, 0.59, 1.07, 0.09],
  ghost: [0.71, 0.5, 1.15, 0.07],
  feet: [0.48, 0.67, 0.9, 0.19],
  head: [0.5, 0.63, 1.21, 0.03],
  fat: [0.73, 0.67, 1.11, 0.09],
  tall: [0.42, 0.38, 1.15, 0.11],
  serpent: [2.0, 0.57, 1.19, 0.3],
};

/** 동작이 가만히보다 더 내미는 만큼(몸 가운데 가장 큰 값) */
const ANIM_MORE: Record<Anim, Reach> = {
  idle: [0, 0, 0, 0],
  walk: [0.17, 0.08, 0.21, 0.06],
  windup: [0.29, 0, 0.58, 0.1],
  attack: [0.23, 0.63, 0.08, 0.21],
  crow: [0.4, 0.04, 0.44, 0],
  stun: [0.08, 0.06, 0, 0.21],
  hurt: [0.4, 0.02, 0.19, 0.15],
  spawn: [0.15, 0.1, 0.54, 0.27],
  fly: [0.04, 0.08, 0.65, 0],
  burrow: [0.04, 0.02, 0.04, 0.08],
};

/** 위에서 떨어져 등장하는 몸(알·닭대가리)이 등장 때 위로 더 쓰는 높이 */
const DROP_UP = 1.72;

const TAIL_MORE: Record<TailStyle, Reach> = {
  none: [0, 0, 0, 0],
  stub: [0.08, 0.06, 0.02, 0.02],
  fan: [0.17, 0.06, 0.02, 0],
  sickle: [0.48, 0, 0.02, 0.04],
  long: [1.0, 0, 0.02, 0.27],
  flame: [0.4, 0.02, 0.06, 0],
  bone: [0.17, 0.06, 0.02, 0],
};

const COMB_MORE: Record<CombStyle, Reach> = {
  none: [0, 0, 0, 0],
  single: [0.08, 0.06, 0.25, 0],
  rose: [0.17, 0.06, 0.25, 0.02],
  crown: [0.13, 0.15, 0.27, 0],
  spike: [0.21, 0.17, 0.31, 0.02],
  flame: [0.42, 0.14, 0.42, 0],
  droop: [0.04, 0.04, 0.25, 0],
  twin: [0.15, 0.23, 0.29, 0.02],
};

const BEAK_MORE: Record<BeakStyle, Reach> = {
  none: [0, 0, 0, 0],
  short: [0.02, 0.1, 0.02, 0],
  hook: [0.02, 0.13, 0.04, 0.02],
  long: [0.04, 0.46, 0.38, 0.15],
  broken: [0.04, 0.02, 0.02, 0.02],
  saw: [0.04, 0.33, 0.27, 0.08],
};

/** 장신구(가장 크게 달았을 때) */
const EXTRA_MORE: Record<ChickenExtraKind, Reach> = {
  helmet: [0.19, 0.15, 0.35, 0],
  bandana: [0.4, 0.04, 0.08, 0],
  armor: [0, 0.04, 0.02, 0.04],
  lidShield: [0, 0.33, 0.21, 0.17],
  skewer: [0.69, 1.06, 0.02, 0.02],
  gat: [0.85, 0.77, 0.5, 0.13],
  satgat: [0.46, 0.29, 0.31, 0.02],
  bomb: [0.48, 0.02, 0.46, 0],
  scarf: [0.48, 0.08, 0.02, 0.17],
  halo: [0.23, 0.27, 0.44, 0.02],
  crack: [0.02, 0.06, 0.02, 0],
  sack: [0.02, 0.29, 0.02, 0.06],
  horn: [0.08, 0.52, 0.52, 0.02],
  spurs: [0.06, 0.02, 0.02, 0.1],
  talisman: [0.04, 0.25, 0.08, 0.19],
  candle: [0.04, 0.04, 0.52, 0],
  eggBelt: [0.02, 0.04, 0.02, 0.04],
  wingBlade: [0.48, 0.58, 0.71, 0.13],
  secondHead: [0.71, 0.02, 0.42, 0],
  chain: [0.15, 0.13, 0.02, 0.19],
  drum: [0.42, 0.02, 0.25, 0],
  crownGold: [0.33, 0.38, 0.73, 0.02],
  blindfold: [0.33, 0.08, 0.04, 0.08],
  mask: [0.02, 0.1, 0.13, 0],
};

/** 기운은 시간에 따라 일렁이므로 잰 값에 여유를 더 두었다 */
const AURA_MORE: Record<AuraKind, Reach> = {
  glow: [0.64, 0.6, 0.56, 0.5],
  flame: [0.5, 0.45, 0.72, 0.25],
  frost: [0.54, 0.5, 0.35, 0.31],
  shadow: [0.58, 0.56, 0.7, 0.35],
  spark: [0.62, 0.56, 0.47, 0.43],
  poison: [0.56, 0.52, 0.3, 0.29],
  dawn: [0.95, 1.02, 0.68, 0.62],
};

/** 잰 값 위에 얹는 여유(먹선의 번짐, 떨림) */
const MARGIN = 0.05;
/** 표를 잴 때 쓴 크기. 이보다 작은 닭은 먹선이 몸에 견주어 굵으므로 그만큼 더 준다 */
const MEASURED_AT = 40;
const INK_AT_MEASURE = kit.inkWeight(MEASURED_AT) / MEASURED_AT;

/**
 * 이 생김새·동작의 그림이 벗어나지 않는 네모(월드 단위, 원점 = 발). 오른쪽을 보는 기준.
 * anim 을 주지 않으면 모든 동작을 품는 네모를 준다. 왼쪽을 볼 때는 x0 과 x1 을 뒤집어 부호를 바꾼다.
 */
export function chickenBounds(look: ChickenLook, anim?: Anim): Bounds {
  const r = resolveLook(look);
  const base = IDLE[look.body];
  const reach = [0, 0, 0, 0];
  const widen = (more: Reach): void => {
    for (let i = 0; i < 4; i++) if (more[i]! > reach[i]!) reach[i] = more[i]!;
  };
  // 부품은 저마다 다른 데 붙으므로 더하지 않고 가장 멀리 가는 것만 센다
  widen(TAIL_MORE[r.tail]);
  widen(COMB_MORE[r.comb]);
  widen(BEAK_MORE[r.beak]);
  for (const e of r.extras) widen(EXTRA_MORE[e.kind]);
  if (look.aura) widen(AURA_MORE[look.aura.kind]);

  const act = [0, 0, 0, 0];
  const drops = spawnStyle(look.body) === 'drop';
  const during = (a: Anim): void => {
    const more = ANIM_MORE[a];
    for (let i = 0; i < 4; i++) if (more[i]! > act[i]!) act[i] = more[i]!;
    if (a === 'spawn' && drops && DROP_UP > act[2]!) act[2] = DROP_UP;
  };
  if (anim === undefined) for (const a of Object.keys(ANIM_MORE) as Anim[]) during(a);
  else during(anim);

  const s = look.size;
  const pad = MARGIN + Math.max(0, kit.inkWeight(s) / s - INK_AT_MEASURE);
  return {
    x0: -(base[0] + reach[0]! + act[0]! + pad) * s,
    y0: -(base[2] + reach[2]! + act[2]! + pad) * s,
    x1: (base[1] + reach[1]! + act[1]! + pad) * s,
    y1: (base[3] + reach[3]! + act[3]! + pad) * s,
  };
}
