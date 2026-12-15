/**
 * 닭 찾기용 격자. 매 틱 다시 채운다(연결 리스트를 형식 배열에 담아 할당이 없다).
 * 반지름이 큰 닭(우두머리·정예)은 격자에 넣지 않고 따로 훑는다 — 그래야 작은 닭 질의가 좁게 유지된다.
 */
import type { SimEnemy } from './internal';

const CELL = 56;
const BIG_RADIUS = 40;

export class EnemyGrid {
  private cols = 1;
  private rows = 1;
  private ox = 0;
  private oy = 0;
  private head = new Int32Array(1);
  private next = new Int32Array(512);
  private items: SimEnemy[] = [];
  private bigs: SimEnemy[] = [];
  /** 격자에 든 닭 가운데 가장 큰 반지름 */
  private maxR = 0;

  resize(w: number, h: number): void {
    const margin = CELL * 2;
    this.ox = -w / 2 - margin;
    this.oy = -h / 2 - margin;
    this.cols = Math.ceil((w + margin * 2) / CELL);
    this.rows = Math.ceil((h + margin * 2) / CELL);
    const n = this.cols * this.rows;
    if (this.head.length < n) this.head = new Int32Array(n);
  }

  rebuild(enemies: readonly SimEnemy[]): void {
    const { head, cols, rows, ox, oy } = this;
    head.fill(-1, 0, cols * rows);
    if (this.next.length < enemies.length) this.next = new Int32Array(enemies.length * 2);
    const next = this.next;
    const items = this.items;
    const bigs = this.bigs;
    items.length = 0;
    bigs.length = 0;
    let maxR = 0;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead) continue;
      if (e.radius > BIG_RADIUS) {
        bigs.push(e);
        continue;
      }
      let cx = ((e.x - ox) / CELL) | 0;
      let cy = ((e.y - oy) / CELL) | 0;
      if (cx < 0) cx = 0;
      else if (cx >= cols) cx = cols - 1;
      if (cy < 0) cy = 0;
      else if (cy >= rows) cy = rows - 1;
      const c = cy * cols + cx;
      const k = items.length;
      items.push(e);
      next[k] = head[c];
      head[c] = k;
      if (e.radius > maxR) maxR = e.radius;
    }
    this.maxR = maxR;
  }

  /**
   * 원 (x, y, r) 과 몸이 겹치는 산 닭을 out 에 담는다(out 은 비우고 쓴다). 담은 수를 돌려준다.
   * 등장 연출 중인 닭도 담긴다 — 걸러 내는 것은 부르는 쪽 몫.
   */
  query(x: number, y: number, r: number, out: SimEnemy[]): number {
    out.length = 0;
    const { head, next, items, cols, rows, ox, oy } = this;
    const reach = r + this.maxR;
    let x0 = ((x - reach - ox) / CELL) | 0;
    let x1 = ((x + reach - ox) / CELL) | 0;
    let y0 = ((y - reach - oy) / CELL) | 0;
    let y1 = ((y + reach - oy) / CELL) | 0;
    if (x0 < 0) x0 = 0;
    if (y0 < 0) y0 = 0;
    if (x1 >= cols) x1 = cols - 1;
    if (y1 >= rows) y1 = rows - 1;
    for (let cy = y0; cy <= y1; cy++) {
      const row = cy * cols;
      for (let cx = x0; cx <= x1; cx++) {
        let k = head[row + cx];
        while (k >= 0) {
          const e = items[k];
          if (!e.dead) {
            const dx = e.x - x;
            const dy = e.y - y;
            const rr = r + e.radius;
            if (dx * dx + dy * dy <= rr * rr) out.push(e);
          }
          k = next[k];
        }
      }
    }
    const bigs = this.bigs;
    for (let i = 0; i < bigs.length; i++) {
      const e = bigs[i];
      if (e.dead) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const rr = r + e.radius;
      if (dx * dx + dy * dy <= rr * rr) out.push(e);
    }
    return out.length;
  }
}
