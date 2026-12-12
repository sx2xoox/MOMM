/**
 * 연출 등록소.
 *
 * 시뮬레이션은 "무슨 일이 났다"(FxEvent)만 쌓는다. 그 일을 입자·흔들림·번쩍임으로 옮기는 것이 연출이다.
 *
 * 새 연출을 더하려면: 이 폴더(src/render/fx)에 파일 하나를 두고 defineFx('이름', (ev, fx) => {…}) 를 부른다.
 * 목록은 따로 고치지 않는다(index.ts 가 폴더를 통째로 읽는다). 콘텐츠는 ctx.fx('이름', x, y, { … }) 로 부른다.
 * 등록되지 않은 이름은 개발 중에 한 번 알려 주고 작은 먼지로 대신한다.
 *
 * 색의 약속: 더운 색 = 닭, 찬 색 = 밤손님, 치자색 = 주울 것.
 * 색을 주지 않은 연출은 밤손님 쪽(찬 색)으로 그린다 — 닭 쪽 콘텐츠는 c 에 더운 색을 넘긴다.
 */
import type { FxEvent, WorldView } from '@/sim/types';
import type { RenderSettings } from '../layers/shared';
import type { Color } from '../look';
import type { FloatTextOpts, NumberStyle } from '../numbers';
import type { BurstSpec, ParticleKind, RingOpts, ShapeOpts } from '../particles';
import type { DecalKind, DecalOpts } from './api';

/** 그림용 난수. 시뮬레이션의 난수와 섞이지 않는다 */
export interface FxRandom {
  /** [0, 1) */
  next(): number;
  range(min: number, max: number): number;
  /** [min, max] 정수 */
  int(min: number, max: number): number;
  sign(): number;
  angle(): number;
  chance(p: number): boolean;
  pick<T>(arr: readonly T[]): T;
}

/** 연출이 쓸 수 있는 것 전부 */
export interface FxApi {
  /** 지금의 싸움터 (읽기만) */
  readonly world: WorldView;
  /** 연출 시계(초). 히트스톱 동안에는 멈춘다 */
  readonly time: number;
  readonly rng: FxRandom;
  readonly settings: RenderSettings;
  /** 입자 통이 찬 정도 0..1 */
  readonly load: number;

  // ── 입자 ──
  /** 입자 여럿. spec 은 파일 위쪽에 상수로 두고 돌려쓴다 */
  burst(kind: ParticleKind, x: number, y: number, n: number, spec: BurstSpec, color?: Color): void;
  /** 화면이 붐빌 때 줄여서 돌려주는 개수 (min 아래로는 줄지 않는다) */
  count(n: number, min?: number): number;
  /** 퍼지는 고리. radius 는 다 퍼졌을 때의 반지름(월드 단위) */
  ring(x: number, y: number, radius: number, color: Color, opts?: RingOpts): void;
  /** 고리의 깨진 조각: 떨어지며 to 색으로 식는다 */
  shard(x: number, y: number, radius: number, start: number, span: number, color: Color, to: Color, width: number, life?: number): void;
  /** 베는 호 */
  slash(x: number, y: number, angle: number, radius: number, color: Color, opts?: ShapeOpts & { arc?: number }): void;
  /** 순간 광선 */
  beam(x: number, y: number, angle: number, length: number, color: Color, opts?: ShapeOpts): void;
  /** 벼락 줄기 */
  bolt(x: number, y: number, angle: number, length: number, color: Color, opts?: ShapeOpts): void;
  /** 위로 솟는 불줄기 */
  flare(x: number, y: number, height: number, color: Color, opts?: ShapeOpts): void;
  /** 대장 표식이 벗겨져 날아간다 */
  crown(x: number, y: number, z: number, vx: number, vy: number, vz: number): void;

  // ── 화면 ──
  /** 흔들림 0..1 (설정의 흔들림 세기가 곱해진다) */
  shake(amount: number): void;
  /** 화면 전체를 물들였다 뺀다. reduceFlash 면 약해진다 */
  flash(color: Color, strength: number, seconds?: number): void;
  /** 화면 가장자리가 종이처럼 뜯겨 들어왔다 물러난다. from = 맞은 쪽(rad), 생략하면 사방 */
  edge(strength: number, seconds?: number, from?: number, color?: Color): void;
  /** 히트스톱. 잇달아 불러도 쌓이지 않는다 */
  freeze(seconds: number): void;
  /** 바닥 자국. 한꺼번에 너무 많거나 이미 얼룩진 자리면 남기지 않고 false */
  decal(x: number, y: number, kind: DecalKind, opts?: DecalOpts): boolean;
  /** 잠깐 켜졌다 꺼지는 빛 */
  light(x: number, y: number, radius: number, color: Color, strength: number, seconds?: number): void;

  // ── 숫자와 글 ──
  /** 떠오르는 숫자. target 을 주면 잇단 타격이 한 숫자에 모인다 */
  number(x: number, y: number, value: number, style: NumberStyle, target?: number): void;
  /** 떠오르는 짧은 글 */
  text(x: number, y: number, str: string, opts?: FloatTextOpts): void;

  // ── 단계가 있는 연출 ──
  /** seconds 뒤에 한 번 */
  after(seconds: number, fn: (fx: FxApi) => void): void;
  /** seconds 동안 프레임마다. t = 시작 뒤 흐른 시간. false 를 돌려주면 그만둔다 */
  run(seconds: number, fn: (t: number, dt: number, fx: FxApi) => boolean | void): void;
  /** 연출끼리 주고받는 기억 (이름으로 찾고, 없으면 make 로 만든다) */
  mem<T>(key: string, make: () => T): T;
  /** 화면에 걸치는 자리인가 */
  onScreen(x: number, y: number, margin?: number): boolean;
}

/** times = 한 자리에 겹쳐서 하나로 합쳐진 횟수 (합치지 않는 연출은 늘 1). 합쳐지면 ev.n 은 더한 값이다 */
export type FxHandler = (ev: Readonly<FxEvent>, fx: FxApi, times: number) => void;

export interface FxOptions {
  /** 한 프레임 안에 이 거리(월드 단위) 안에서 난 같은 연출을 하나로 합친다 */
  merge?: number;
  /** 합친 뒤에도 이 시간(초) 안에 같은 자리에서 또 나면 건너뛰고 다음 번에 얹는다 */
  gap?: number;
  /** 한 프레임에 이 수까지만 (기본 32). 넘는 것은 버린다 */
  max?: number;
  /** 화면 밖에서 난 일이어도 그린다 (흔들림·번쩍임·우두머리) */
  always?: boolean;
}

export interface FxEntry {
  kind: string;
  handler: FxHandler;
  merge: number;
  gap: number;
  max: number;
  always: boolean;
  /** 이번 프레임에 쓴 횟수와 그 프레임의 번호 (장치가 센다) */
  used: number;
  stamp: number;
}

const registry = new Map<string, FxEntry>();

export function defineFx(kind: string, handler: FxHandler, opts?: FxOptions): void {
  registry.set(kind, {
    kind,
    handler,
    merge: opts?.merge ?? 0,
    gap: opts?.gap ?? 0,
    max: opts?.max ?? 32,
    always: opts?.always ?? false,
    used: 0,
    stamp: -1,
  });
}

export const findFx = (kind: string): FxEntry | undefined => registry.get(kind);
export const hasFx = (kind: string): boolean => registry.has(kind);
/** 등록된 연출 이름 전부 */
export const fxKinds = (): string[] => [...registry.keys()];
