/**
 * 밤길 덧판(지도·이야기·우두머리 쪽지·멈춤·결과·안내)의 셈. DOM 을 모른다 — tests/ui/night.test.ts 가 그대로 돌린다.
 */
import { hash01 } from '@/core/math';
import { Rng } from '@/core/rng';
import type { GuideId } from '@/game/state';
import { PAD_LABEL } from '@/input/pad';
import type { InputDevice } from '@/input/types';
import { accountLevelInfo } from '@/meta';
import type { Settings } from '@/meta';
import { tx } from '@/i18n';
import { t } from '@/i18n/ko';
import { Bosses, Mutators } from '@/sim/registry';
import type { MapNode, RunResult } from '@/sim/types';

// ── 새로 열린 깊이 ──────────────────────────────────────────────────────────

/**
 * 결과의 「깊이 n 열림」 도장에 올린 풍선: 새 깊이의 이름과 한 줄(출발 장의 깊이 풍선과 같은 꼴), 자세한 것은 더 보기.
 * 그 깊이의 변덕이 없으면 「깊이 n」 과 도장의 글을 그대로 쓴다.
 */
export function depthOpenedTip(n: number): { name: string; desc: string; detail?: string[] } {
  const def = Mutators.all().find((m) => m.kind === 'depth' && m.depth === n);
  if (!def) return { name: t('night.map.depth', { n }), desc: t('night.results.depth', { n }) };
  return { name: t('depart.depthName', { n, name: tx(def.name) }), desc: tx(def.desc), detail: (def.detail ?? []).map((l) => tx(l)) };
}

// ── 우두머리 길목 ────────────────────────────────────────────────────────────

/** 우두머리 길목에 서는 우두머리 id. 우두머리 둘(bossNext)이면 둘째까지 */
export function bossIdsOf(n: Pick<MapNode, 'bossId' | 'bossNext'>): string[] {
  const out: string[] = [];
  if (n.bossId) out.push(n.bossId);
  if (n.bossNext && n.bossNext !== n.bossId) out.push(n.bossNext);
  return out;
}

/**
 * 우두머리 길목의 이름. 망루(scout ≥ 1)가 있거나 본 적 있는 우두머리는 그 이름, 아니면 kind(「우두머리」).
 * 우두머리 둘이면 둘을 「 · 」로 잇는다. 하나도 모르면 kind 하나.
 */
export function bossNodeName(n: Pick<MapNode, 'bossId' | 'bossNext'>, scout: number, seen: (id: string) => boolean, kind: string): string {
  const names = bossIdsOf(n).map((id) => {
    const def = Bosses.find(id);
    return def && (scout >= 1 || seen(id)) ? tx(def.name) : null;
  });
  if (names.every((x) => x === null)) return kind;
  return names.map((x) => x ?? kind).join(' · ');
}

// ── 길목 지도의 자리 ─────────────────────────────────────────────────────────

/** across: 왼쪽에서 오른쪽으로 간다(넓은 화면) · up: 아래에서 위로 간다(세워 든 전화기) */
export type MapAxis = 'across' | 'up';

export interface Spot {
  x: number;
  y: number;
}

export interface MapLayout {
  /** 길목 id → 자리(px, 지도 칸 기준) */
  spots: Map<number, Spot>;
  /** 굴 어귀(출발점)의 자리 */
  start: Spot;
  /** 열 사이 간격(px). 길목 도장의 크기를 정할 때 쓴다 */
  step: number;
}

/** 우두머리 칸은 길목 칸보다 넓게 잡는다(그림자가 크다) */
const BOSS_SPAN = 1.35;
/** 길목을 손으로 찍은 것처럼 조금씩 비낀다 (간격에 대한 비율) */
const JITTER = 0.1;

/**
 * 길목들을 w × h 칸에 놓는다. 굴 어귀가 맨 앞, 열마다 한 줄, 우두머리가 맨 끝.
 * 행(0..2)은 진행 방향에 직각으로 늘어선다. pad 는 가장자리에 남길 여백(px).
 */
export function layoutMap(nodes: readonly MapNode[], w: number, h: number, axis: MapAxis, pad: number): MapLayout {
  const cols = nodes.reduce((m, n) => Math.max(m, n.col), 0) + 1;
  const bossCols = new Set(nodes.filter((n) => n.kind === 'boss').map((n) => n.col));
  // 진행 방향의 칸: 출발점 하나 + 열마다 하나 (우두머리 열은 넓다)
  const spans: number[] = [1];
  for (let c = 0; c < cols; c++) spans.push(bossCols.has(c) ? BOSS_SPAN : 1);
  const total = spans.reduce((a, b) => a + b, 0) - (spans[0]! + spans[spans.length - 1]!) / 2;
  const along = axis === 'across' ? w : h;
  const across = axis === 'across' ? h : w;
  const usable = Math.max(1, along - pad * 2);
  const step = usable / Math.max(1, total);
  const centers: number[] = [];
  let at = 0;
  for (let i = 0; i < spans.length; i++) {
    if (i > 0) at += ((spans[i - 1]! + spans[i]!) / 2) * step;
    centers.push(pad + at);
  }
  const rowGap = Math.min(step * 1.2, (across - pad * 2) / 2);
  const mid = across / 2;
  const place = (a: number, b: number): Spot => (axis === 'across' ? { x: a, y: b } : { x: b, y: h - a });

  const spots = new Map<number, Spot>();
  for (const n of nodes) {
    const jitterA = (hash01(n.id * 7 + 3) - 0.5) * step * JITTER * 2;
    const jitterB = (hash01(n.id * 13 + 5) - 0.5) * rowGap * JITTER * 2;
    const boss = n.kind === 'boss';
    const a = centers[n.col + 1]! + (boss ? 0 : jitterA);
    const b = mid + (n.row - 1) * rowGap + (boss ? 0 : jitterB);
    spots.set(n.id, place(a, b));
  }
  return { spots, start: place(centers[0]!, mid), step };
}

/**
 * 붓으로 그은 길 한 줄의 윤곽(SVG path). 붓이 닿는 쪽이 굵고 들리는 쪽이 가늘다.
 * 같은 seed 면 같은 획이다. width 는 가장 굵은 곳의 폭(px).
 */
export function brushPath(a: Spot, b: Spot, width: number, seed: number): string {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.5) return '';
  const nx = -dy / len;
  const ny = dx / len;
  // 곧게 긋지 않는다: 가운데가 조금 휜다
  const bend = (hash01(seed * 3 + 1) - 0.5) * len * 0.16;
  const cx = (a.x + b.x) / 2 + nx * bend;
  const cy = (a.y + b.y) / 2 + ny * bend;
  const N = 14;
  const left: string[] = [];
  const right: string[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const u = 1 - t;
    const x = u * u * a.x + 2 * u * t * cx + t * t * b.x;
    const y = u * u * a.y + 2 * u * t * cy + t * t * b.y;
    // 곡선의 접선 → 법선
    const tx = 2 * u * (cx - a.x) + 2 * t * (b.x - cx);
    const ty = 2 * u * (cy - a.y) + 2 * t * (b.y - cy);
    const tl = Math.hypot(tx, ty) || 1;
    const px = -ty / tl;
    const py = tx / tl;
    const swell = t < 0.25 ? 0.55 + (t / 0.25) * 0.45 : 1 - ((t - 0.25) / 0.75) * 0.7;
    const wobble = 1 + (hash01(seed * 17 + i) - 0.5) * 0.22;
    const hw = (width / 2) * swell * wobble;
    left.push(`${(x + px * hw).toFixed(1)} ${(y + py * hw).toFixed(1)}`);
    right.push(`${(x - px * hw).toFixed(1)} ${(y - py * hw).toFixed(1)}`);
  }
  return `M${left.join('L')}L${right.reverse().join('L')}Z`;
}

/** 숫자 키(1·2·3…)로 고를 때의 차례: 위에서 아래(세운 지도에서는 왼쪽에서 오른쪽)로 */
export function choiceOrder(nodes: readonly MapNode[], choices: readonly number[]): number[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return choices
    .filter((id) => byId.has(id))
    .slice()
    .sort((x, y) => byId.get(x)!.row - byId.get(y)!.row || x - y);
}

export type LinkState = 'walked' | 'open' | 'ahead' | 'behind';

/**
 * 길 한 줄의 처지. walked 지나온 길 · open 지금 고를 수 있는 길 · ahead 아직 안 간 앞길 · behind 이제 못 가는 길
 */
export function linkState(from: MapNode | null, to: MapNode, at: number, nodes: readonly MapNode[]): LinkState {
  const here = at >= 0 ? nodes[at] : undefined;
  if (from === null) {
    if (to.visited) return 'walked';
    return at < 0 ? 'open' : 'behind';
  }
  if (from.visited && to.visited) return 'walked';
  if (from.id === at) return 'open';
  const col = here ? here.col : -1;
  return from.col > col ? 'ahead' : 'behind';
}

// ── 시간과 셈 ────────────────────────────────────────────────────────────────

/** 초 → 12:05 · 1:02:03 */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const two = (n: number): string => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${two(m)}:${two(r)}` : `${m}:${two(r)}`;
}

/** 0..1 → 처음은 빠르고 끝에서 느려지는 셈 (깃털이 세어 올라가는 속도) */
export function easeOut(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return 1 - (1 - x) ** 3;
}

/** 세어 올라가는 수: 지금(ms)에 보일 값 */
export function countAt(target: number, elapsedMs: number, durationMs: number): number {
  if (durationMs <= 0 || elapsedMs >= durationMs) return target;
  return Math.round(target * easeOut(elapsedMs / durationMs));
}

/** 세는 데 걸리는 시간(ms): 작은 수는 짧게, 큰 수도 1.4초를 넘지 않는다 */
export function countDuration(target: number): number {
  if (target <= 0) return 0;
  return Math.round(Math.min(1400, 320 + Math.log10(target + 1) * 360));
}

// ── 밤눈 막대 ────────────────────────────────────────────────────────────────

export interface BarLeg {
  level: number;
  /** 이 단계 막대의 시작과 끝 (0..1) */
  from: number;
  to: number;
}

/**
 * 밤눈 막대가 차오르는 길. 단계를 넘으면 끝까지 찬 뒤 다음 단계의 빈 막대에서 다시 찬다.
 * 단계를 많이 넘었으면 가운데 단계들은 건너뛰고 처음과 마지막 둘만 그린다.
 */
export function accountLegs(xpBefore: number, xpAfter: number): BarLeg[] {
  const a = accountLevelInfo(Math.max(0, xpBefore));
  const b = accountLevelInfo(Math.max(xpBefore, xpAfter));
  const ratio = (into: number, need: number): number => (need > 0 ? Math.min(1, Math.max(0, into / need)) : 0);
  if (a.level === b.level) return [{ level: a.level, from: ratio(a.into, a.need), to: ratio(b.into, b.need) }];
  return [
    { level: a.level, from: ratio(a.into, a.need), to: 1 },
    { level: b.level, from: 0, to: ratio(b.into, b.need) },
  ];
}

// ── 결과 화면의 한 줄 ────────────────────────────────────────────────────────

export type DawnKey = `d${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12}`;
export type WinKey = `w${1 | 2 | 3 | 4 | 5 | 6}`;

export interface LineFacts {
  won: boolean;
  result: Pick<RunResult, 'act' | 'time' | 'kills' | 'killedBy' | 'level'>;
  depth: number;
  /** killedBy 가 우두머리인가 */
  byBoss: boolean;
  /** 판의 씨앗 (ResultsView.seed). 줄을 고르는 난수가 여기서 나온다 */
  seed?: string;
}

const DAWN_PLAIN: readonly DawnKey[] = ['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8'];
const WIN_PLAIN: readonly WinKey[] = ['w1', 'w2', 'w3', 'w4', 'w5'];

/** 이 판에 맞는 조건 붙은 줄 (docs/plan/story.md 5.1 · 5.2) */
export function conditionalLines(f: LineFacts): Array<DawnKey | WinKey> {
  if (f.won) return f.depth >= 1 ? ['w6'] : [];
  const out: DawnKey[] = [];
  if (f.result.act === 1 && f.result.time < 150) out.push('d9');
  if (f.byBoss) out.push('d10');
  if (f.result.act >= 5) out.push('d11');
  if (f.result.kills >= 1000) out.push('d12');
  return out;
}

/**
 * 판 하나의 이름: 씨앗과 그 판의 기록. 같은 판의 결과면 같고, 다른 판이면 다르다
 * (오늘 밤은 하루 동안 씨앗이 같으므로 기록까지 본다)
 */
export function lineRunId(f: LineFacts): string {
  return `${f.seed ?? ''}|${f.won ? 1 : 0}|${f.result.act}|${Math.floor(f.result.time)}|${f.result.kills}|${f.result.level}|${f.depth}`;
}

/**
 * 결과 화면 제목 밑의 한 줄을 고른다. 조건에 맞는 줄이 있으면 절반은 그 가운데서, 나머지는 조건 없는 줄에서.
 * 바로 앞에 나온 줄(last)은 뺀다. 난수는 판의 씨앗에서 뽑는다: 같은 판이면 같은 줄이다.
 */
export function pickLine(f: LineFacts, last: string | null): DawnKey | WinKey {
  const rng = new Rng(`line|${lineRunId(f)}`);
  const plain = (f.won ? WIN_PLAIN : DAWN_PLAIN).filter((k) => k !== last);
  const special = conditionalLines(f).filter((k) => k !== last);
  const roll = rng.next();
  if (special.length > 0 && roll < 0.5) return rng.pick(special);
  return rng.pick(plain.length > 0 ? plain : f.won ? WIN_PLAIN : DAWN_PLAIN);
}

/** 결과 화면이 지난번에 보인 줄: 어느 판의 결과였나와 그 줄 */
export interface LineMemory {
  readonly run: string;
  readonly key: DawnKey | WinKey;
}

/**
 * 이번 결과의 줄. 지난번과 같은 판의 결과를 다시 열었으면 그 줄을 그대로 쓰고,
 * 새 판이면 지난 판의 줄을 빼고 고른다. 돌려받은 것을 다음 부름의 last 로 넘긴다.
 */
export function lineFor(f: LineFacts, last: LineMemory | null): LineMemory {
  const run = lineRunId(f);
  if (last !== null && last.run === run) return last;
  return { run, key: pickLine(f, last?.key ?? null) };
}

// ── 첫 판 길잡이의 글쇠 ──────────────────────────────────────────────────────

/** 길잡이 줄 옆에 붙일 글쇠를 고를 때 보는 설정 */
export type GuideKeySettings = Pick<Settings, 'keys' | 'autoAim' | 'autoFire'>;

/** 패드의 막대 이름 (KeyCap 에 그대로 적힌다) */
export const PAD_STICK = { move: 'LS', aim: 'RS' } as const;

/**
 * 길잡이 한 줄 옆에 그릴 글쇠들. 키보드는 배정된 키의 코드(KeyCap 의 code 꼴), 패드는 단추·막대 이름.
 * 터치는 화면에 단추와 막대가 이미 그려져 있으므로 붙이지 않는다. 대장닭 · 울음은 누를 것이 없다.
 */
export function guideKeys(id: GuideId, device: InputDevice, s: GuideKeySettings): string[] {
  if (device === 'touch') return [];
  const first = (a: keyof Settings['keys']): string[] => {
    const code = s.keys[a]?.[0];
    return code ? [code] : [];
  };
  const pad = device === 'gamepad';
  switch (id) {
    case 'move':
      return pad ? [PAD_STICK.move] : [...first('up'), ...first('left'), ...first('down'), ...first('right')];
    case 'shoot':
      if (s.autoAim && s.autoFire) return [];
      return pad ? [PAD_STICK.aim, PAD_LABEL.fire] : first('fire');
    case 'dash':
      return pad ? [PAD_LABEL.dash] : first('dash');
    case 'pick':
      return pad ? [PAD_LABEL.ok] : ['Digit1', 'Digit2', 'Digit3'];
    case 'leader':
    case 'crow':
      return [];
  }
}

// ── 아무 키나 ────────────────────────────────────────────────────────────────

/** 키 누름에서 읽는 것만 (DOM 없이 시험할 수 있게) */
export interface KeyLike {
  key: string;
  repeat: boolean;
  altKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  /** 길잡이(화살표)·입력 관리자(WASD, 멈춤 키)가 이미 쓴 누름 */
  defaultPrevented: boolean;
}

/** "아무 키나"에서 빼는 키: 더 보기·뒤로·홀로 누른 바꿈 키·기능 키 */
const NOT_ANY: ReadonlySet<string> = new Set(['Tab', 'Escape', 'Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock', 'ContextMenu', 'NumLock', 'ScrollLock', 'Fn', 'Dead', 'Process', 'Unidentified']);

/**
 * 이야기·우두머리 쪽지·결과에서 "아무 키나 누르면 넘어간다"에 드는 누름인가.
 * 단추에 초점이 있을 때의 Enter·Space 는 단추가 받는다(두 번 넘어가지 않게).
 */
export function isAnyKey(ev: KeyLike, onButton: boolean): boolean {
  if (ev.repeat || ev.altKey || ev.ctrlKey || ev.metaKey || ev.defaultPrevented) return false;
  if (NOT_ANY.has(ev.key)) return false;
  if (/^F\d{1,2}$/.test(ev.key)) return false;
  if (onButton && (ev.key === 'Enter' || ev.key === ' ')) return false;
  return true;
}

// ── 결과의 차례 ──────────────────────────────────────────────────────────────

/** 결과 덧판이 차례로 보이는 때(ms, 덧판이 뜬 뒤부터) */
export interface ResultsTimeline {
  /** 깃털이 세어지기 시작하는 때와 걸리는 시간 */
  featherAt: number;
  featherMs: number;
  /** 밤눈 막대가 차기 시작하는 때와 단계 하나에 걸리는 시간 */
  eyeAt: number;
  legMs: number;
  /** 도장이 찍히기 시작하는 때와 도장 사이 */
  stampAt: number;
  stampMs: number;
  /** 다 끝나는 때 */
  end: number;
}

export function resultsTimeline(feathers: number, legs: number, stamps: number): ResultsTimeline {
  const featherAt = 320;
  const featherMs = countDuration(feathers);
  const eyeAt = featherAt + featherMs + 140;
  const legMs = 560;
  const stampAt = eyeAt + Math.max(1, legs) * legMs + 120;
  const stampMs = 240;
  return { featherAt, featherMs, eyeAt, legMs, stampAt, stampMs, end: stampAt + stamps * stampMs };
}

/** 밤눈 막대가 지금 어디까지 찼나: 몇 번째 단계의 막대가 얼마나 */
export function legAt(legs: readonly BarLeg[], elapsedInBar: number, legMs: number): { index: number; fill: number } {
  if (legs.length === 0) return { index: 0, fill: 0 };
  const i = Math.max(0, Math.min(legs.length - 1, Math.floor(Math.max(0, elapsedInBar) / legMs)));
  const leg = legs[i]!;
  const k = elapsedInBar >= legs.length * legMs ? 1 : easeOut(Math.min(1, Math.max(0, elapsedInBar - i * legMs) / legMs));
  return { index: i, fill: leg.from + (leg.to - leg.from) * k };
}
