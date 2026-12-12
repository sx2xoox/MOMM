/**
 * 소리 조리법. 소리 하나는 "겹(layer)의 목록"이라는 자료다. 코드가 아니다.
 *
 * 겹의 종류
 *  osc    떠는 것 하나(사인·세모·톱니·네모). 음높이가 시간에 따라 움직인다
 *  noise  걸러 낸 잡음. 바람, 숨, 깃털, 종이, 불
 *  pluck  뜯는 줄(Karplus-Strong). 가야금·거문고·활시위
 *  fm     떠는 것 둘(한쪽이 다른 쪽을 흔든다). 벌레 소리, 구슬
 *  modal  울림통. 맞으면 저마다 다른 높이와 길이로 우는 것들 — 가죽·나무·쇠·사기
 *  voice  목. 떨리는 숨을 목구멍 모양(formant)으로 걸러 낸다 — 닭
 *
 * 숫자의 단위: 시간은 초, 높이는 Hz, 세기는 0..1.
 */

/** [시각(초), 값] */
export type Pt = readonly [number, number];
/** 값 하나, 또는 시간에 따라 꺾이는 선 */
export type Curve = number | readonly Pt[];

/** 치고 빠지는 세기: a 초 동안 오르고, h 초 머물고, d 초에 걸쳐 사그라진다(-60dB) */
export interface Strike {
  a?: number;
  h?: number;
  d: number;
}
/** 세기 곡선. 꺾은선으로 주면 마지막 점이 겹의 길이다 */
export type Env = Strike | readonly Pt[];

export type FilterType = 'lp' | 'hp' | 'bp' | 'notch' | 'peak' | 'ls' | 'hs';
export interface FilterSpec {
  type: FilterType;
  f: Curve;
  q?: number;
  /** peak·ls·hs 의 올리고 내림(dB) */
  db?: number;
}

/** 목구멍·몸통의 울림 자리 하나. 여러 개를 나란히 세운다 */
export interface Formant {
  f: Curve;
  q?: number;
  gain?: number;
}

/** 떨림(농현·요성). depth 는 반음 단위 */
export interface Vibrato {
  rate: number;
  depth: number;
  /** 이만큼 지난 뒤부터 */
  delay?: number;
  /** 이 시간에 걸쳐 깊어진다 */
  grow?: number;
}

/** 같은 겹을 여러 번 친다(굴림채, 구르는 엽전, 튀는 채) */
export interface Repeat {
  n: number;
  /** 간격(초) */
  every: number;
  /** 간격이 매번 이 배수로 변한다 (<1 이면 점점 빨라진다) */
  accel?: number;
  /** 세기가 매번 이 배수로 변한다 */
  decay?: number;
  /** 높이가 매번 이 배수로 변한다 */
  pitch?: number;
  /** 간격을 이 비율만큼 흩뜨린다 (0..1) */
  jitter?: number;
  /** 좌우로 이만큼 흩뿌린다 (0..1) */
  spread?: number;
}

interface LayerBase {
  /** 겹의 세기 (기본 1) */
  gain?: number;
  env?: Env;
  /** 시작 시각(초) */
  at?: number;
  /** -1 왼쪽 .. 1 오른쪽 */
  pan?: number;
  /** 차례로 거치는 거르개 */
  filters?: readonly FilterSpec[];
  /** 나란히 세운 울림 자리. 있으면 소리가 이 합으로 바뀐다 */
  formants?: readonly Formant[];
  /** formants 를 쓸 때 거르지 않은 소리를 섞는 양 */
  dry?: number;
  /** 찌그러뜨림 0..1 */
  drive?: number;
  /** 세기 떨림. depth 0..1 */
  tremolo?: { rate: Curve; depth: number };
  repeat?: Repeat;
}

export type Wave = 'sine' | 'tri' | 'saw' | 'square';

export interface OscLayer extends LayerBase {
  kind: 'osc';
  wave?: Wave;
  freq: Curve;
  /** 배음 세기 [1배, 2배, 3배…]. 주면 wave 대신 이것을 쓴다 */
  partials?: readonly number[];
  vib?: Vibrato;
  /** 음높이가 제멋대로 흔들리는 양 (0.02 = 2%) */
  jitter?: number;
}

export interface NoiseLayer extends LayerBase {
  kind: 'noise';
  color?: 'white' | 'pink' | 'brown';
  /** 자글거림: 초당 rate 번 튀는 알갱이로 쪼갠다. len 은 알갱이 길이(초) */
  grain?: { rate: Curve; len?: number };
}

export interface PluckLayer extends LayerBase {
  kind: 'pluck';
  freq: number;
  /** 울림이 사그라지는 시간(-60dB, 초) */
  decay: number;
  /** 0 어둡다 .. 1 밝다 */
  bright?: number;
  /** 뜯는 자리 0..0.5 (줄 끝에서 얼마나) */
  pos?: number;
  /** 뜯은 뒤 음높이의 움직임(반음). 꺾는 음, 밀어 올리는 음 */
  bend?: Curve;
  vib?: Vibrato;
}

export interface FmLayer extends LayerBase {
  kind: 'fm';
  freq: Curve;
  /** 흔드는 쪽 높이 = freq × ratio */
  ratio: number;
  /** 흔드는 깊이 */
  index: Curve;
  /** 제 소리를 되먹이는 양 */
  feedback?: number;
  vib?: Vibrato;
}

/** [높이 배수, 세기, 사그라지는 시간(초), 피어나는 시간(초)?] */
export type Mode = readonly [number, number, number, number?];

export interface ModalLayer extends LayerBase {
  kind: 'modal';
  freq: number;
  modes: readonly Mode[];
  /** 친 뒤 음높이의 움직임(반음). 가죽은 처음에 높고, 징은 뒤에 휜다 */
  bend?: Curve;
  /** 맥놀이(Hz). 울림마다 살짝 어긋난 짝을 붙인다 */
  beat?: number;
}

export interface VoiceLayer extends LayerBase {
  kind: 'voice';
  /** 목청 높이 */
  f0: Curve;
  /** 높이 흔들림 (0.03 = 3%) */
  jitter?: number;
  /** 쉰 정도 0..1. 한 번 걸러 한 번씩 약하게 떨어 갈라지는 소리를 낸다 */
  rough?: number;
  /** 섞이는 숨 0..1 */
  breath?: number;
  /** 목청 소리의 밝기(Hz). 낮을수록 먹먹하다 */
  tilt?: number;
  vib?: Vibrato;
}

export type Layer = OscLayer | NoiseLayer | PluckLayer | FmLayer | ModalLayer | VoiceLayer;

/** 울리는 자리(구운 소리에 입히는 잔향) */
export interface Space {
  /** 섞는 양 0..1 */
  mix: number;
  /** 잔향 길이(초) */
  time: number;
  /** 높은 소리가 먼저 죽는 정도 0..1 */
  damp?: number;
  /** 방 크기 배수 (기본 1) */
  size?: number;
  /** 잔향이 늦게 오는 시간(초) */
  pre?: number;
}

export interface Recipe {
  layers: readonly Layer[];
  /** 다 섞은 뒤의 가장 큰 값 0..1. 소리의 크기는 여기서 정한다 */
  level: number;
  /** 다 섞은 뒤 찌그러뜨림 0..1 */
  drive?: number;
  /** 다 섞은 뒤 거르개 */
  filters?: readonly FilterSpec[];
  space?: Space;
  /** 길이를 못박는다(초). 없으면 겹과 잔향에서 셈한다 */
  dur?: number;
}

/** 소리가 어떻게 울려야 하는지 — 재생 쪽 규칙 */
export interface SoundOpts {
  /** 동시에 울릴 수 있는 수 (기본 3) */
  voices?: number;
  /** 같은 소리 사이 최소 간격(ms, 기본 25). 그 안에 또 부르면 하나로 뭉친다 */
  gap?: number;
  /** 부를 때마다 높이를 흩뜨리는 폭 (기본 0.03 = ±3%) */
  vary?: number;
  /** 잡음 씨앗만 다른 판을 몇 개 구워 돌려 쓸지 (기본 1) */
  variants?: number;
  /** 자리가 모자랄 때 살아남는 순서 0..3 (기본 1). 3 은 큰 사건: 끝까지 남고, 싸움 소리와 함께 눌리지 않는다 */
  prio?: number;
  /** 얼마나 멀리 가는가. 1 보통, 4 싸움터 끝까지, 0 은 자리와 무관(화면 소리) */
  carry?: number;
}

export interface SoundDef extends SoundOpts {
  name: string;
  recipe: Recipe;
}

/** 음 하나의 주문 */
export interface NoteSpec {
  freq: number;
  /** 길이(초) */
  dur: number;
  /** 시김새 */
  orn?: Ornament;
}
/** plain 곧게 · vib 떠는 음 · break 꺾는 음 · rise 밀어 올림 · fall 흘려 내림 */
export type Ornament = 'plain' | 'vib' | 'break' | 'rise' | 'fall';

export interface InstrumentDef {
  name: string;
  /** 음 하나를 조리법으로 */
  note(spec: NoteSpec): Recipe;
}
