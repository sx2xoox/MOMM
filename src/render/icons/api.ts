/**
 * 도안(아이콘) 규격.
 * 패·연장·재주·살림·업적의 그림은 전부 여기 도안으로 그린다. 이모지·아이콘 세트는 쓰지 않는다.
 * 도안은 64×64 칸 안에 그린다고 생각하고 짠다(원점 = 칸 중심, 반지름 약 26 안쪽).
 */
import type { IconSpec } from '../look';

export type IconG = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface IconApi {
  /** 등록된 도안 이름 전부 */
  motifs(): string[];
  has(motif: string): boolean;
  /** (cx, cy) 를 중심으로 size 픽셀 크기로 그린다. 없는 도안이면 물음표 도장을 그린다 */
  draw(g: IconG, spec: IconSpec, cx: number, cy: number, size: number): void;
}
