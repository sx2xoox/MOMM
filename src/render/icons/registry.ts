/**
 * 도안 등록소.
 *
 * 도안 하나 = 64×64 칸(원점 = 칸 중심, 그림은 반지름 26 안쪽)에 그리는 함수 하나.
 * `motifs/` 아래 파일에서 defineMotif 를 부르면 등록된다(index.ts 의 glob 이 파일을 전부 읽는다).
 */
import type { IconG } from './api';
import type { MotifKit } from './kit';

/** v = 변주 번호(0..n-1 로 접힌 값), tint = 주된 면의 색(없으면 도안이 고른다) */
export type MotifDraw = (g: IconG, v: number, tint: string | undefined, k: MotifKit) => void;

export interface MotifInfo {
  /** 묶음 이름 (도안표·문서 정렬용) */
  group?: string;
  /** 무엇을 그렸나. docs/plan/motifs.md 에 실린다 */
  ko?: string;
  /** 변주별 한마디. 길이가 곧 변주 수다(없으면 변주 하나) */
  vs?: readonly string[];
}

export interface Motif {
  name: string;
  draw: MotifDraw;
  /** 변주 수 (≥ 1) */
  n: number;
  group: string;
  ko: string;
  vs: readonly string[];
}

const motifs = new Map<string, Motif>();
const aliases = new Map<string, string>();

export function defineMotif(name: string, draw: MotifDraw, info: MotifInfo = {}): void {
  if (motifs.has(name) || aliases.has(name)) throw new Error(`도안 이름이 겹친다: ${name}`);
  const vs = info.vs && info.vs.length > 0 ? info.vs : [''];
  motifs.set(name, { name, draw, n: vs.length, group: info.group ?? 'misc', ko: info.ko ?? '', vs });
}

/** 같은 그림을 다른 이름으로도 부를 수 있게 한다 (MOTIFS 목록에는 넣지 않는다) */
export function aliasMotif(alias: string, target: string): void {
  if (motifs.has(alias) || aliases.has(alias)) throw new Error(`도안 이름이 겹친다: ${alias}`);
  aliases.set(alias, target);
}

/** 한 파일의 도안을 한 묶음으로 등록하는 줄임꼴: (이름, 설명, 변주 설명들, 그림) */
export function motifGroup(group: string): (name: string, ko: string, vs: readonly string[], draw: MotifDraw) => void {
  return (name, ko, vs, draw) => defineMotif(name, draw, { group, ko, vs });
}

export function findMotif(name: string): Motif | undefined {
  return motifs.get(name) ?? motifs.get(aliases.get(name) ?? '');
}

export function allMotifs(): Motif[] {
  return [...motifs.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

export function allAliases(): Array<[alias: string, target: string]> {
  return [...aliases.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
}
