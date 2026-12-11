/**
 * 체력바 둘레의 작은 것들: 재, 불티, 얼음 조각, 먹물 방울, 깃털, 금박, 그림자 김, 튄 먹, 타는 종이 조각.
 * 자리를 미리 잡아 둔 배열 하나로 돈다(프레임마다 새 객체를 만들지 않는다). 좌표는 CSS 픽셀.
 * 같은 색끼리 경로 하나에 모아 한 번에 칠한다.
 */
import type { Baked } from './bake';
import { C } from './material';

export const K = {
  ASH: 0,
  SPARK: 1,
  CHIP: 2,
  DRIP: 3,
  FEATHER: 4,
  LEAF: 5,
  WISP: 6,
  DROP: 7,
  SPLAT: 8,
  FLAME: 9,
  BIT: 10,
  SPECK: 11,
} as const;

type G2 = CanvasRenderingContext2D;

export class Parts {
  readonly cap: number;
  n = 0;
  /** 설계 단위 (물리 상수에 곱한다) */
  s = 1;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly life: Float32Array;
  readonly max: Float32Array;
  readonly size: Float32Array;
  readonly rot: Float32Array;
  readonly vr: Float32Array;
  /** 종류마다 쓰임이 다른 칸 두 개 (흔들림 위상, 떨어질 높이 …) */
  readonly a: Float32Array;
  readonly b: Float32Array;
  readonly kind: Uint8Array;
  readonly col: Uint8Array;

  constructor(cap = 400) {
    this.cap = cap;
    this.x = new Float32Array(cap);
    this.y = new Float32Array(cap);
    this.vx = new Float32Array(cap);
    this.vy = new Float32Array(cap);
    this.life = new Float32Array(cap);
    this.max = new Float32Array(cap);
    this.size = new Float32Array(cap);
    this.rot = new Float32Array(cap);
    this.vr = new Float32Array(cap);
    this.a = new Float32Array(cap);
    this.b = new Float32Array(cap);
    this.kind = new Uint8Array(cap);
    this.col = new Uint8Array(cap);
  }

  clear(): void {
    this.n = 0;
  }

  /** 칸이 옮겨지거나 커졌을 때: 날리던 것들도 같은 자리로 옮긴다 (x' = nx + (x - ox) * kx) */
  remap(ox: number, oy: number, nx: number, ny: number, kx: number, ky: number): void {
    const ks = Math.sqrt(kx * ky);
    for (let i = 0; i < this.n; i++) {
      this.x[i] = nx + (this.x[i]! - ox) * kx;
      this.y[i] = ny + (this.y[i]! - oy) * ky;
      this.vx[i]! *= kx;
      this.vy[i]! *= ky;
      this.size[i]! *= ks;
      // 먹방울이 떨어질 높이
      if (this.kind[i] === K.DROP) this.a[i] = ny + (this.a[i]! - oy) * ky;
    }
  }

  add(kind: number, x: number, y: number, vx: number, vy: number, life: number, size: number, col: number, rot = 0, vr = 0, a = 0, b = 0): number {
    if (this.n >= this.cap) return -1;
    const i = this.n++;
    this.kind[i] = kind;
    this.x[i] = x;
    this.y[i] = y;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.life[i] = 0;
    this.max[i] = life;
    this.size[i] = size;
    this.col[i] = col;
    this.rot[i] = rot;
    this.vr[i] = vr;
    this.a[i] = a;
    this.b[i] = b;
    return i;
  }

  private kill(i: number): void {
    const j = --this.n;
    if (i === j) return;
    this.kind[i] = this.kind[j]!;
    this.x[i] = this.x[j]!;
    this.y[i] = this.y[j]!;
    this.vx[i] = this.vx[j]!;
    this.vy[i] = this.vy[j]!;
    this.life[i] = this.life[j]!;
    this.max[i] = this.max[j]!;
    this.size[i] = this.size[j]!;
    this.col[i] = this.col[j]!;
    this.rot[i] = this.rot[j]!;
    this.vr[i] = this.vr[j]!;
    this.a[i] = this.a[j]!;
    this.b[i] = this.b[j]!;
  }

  update(dt: number): void {
    const s = this.s;
    for (let i = this.n - 1; i >= 0; i--) {
      const life = (this.life[i]! += dt);
      if (life >= this.max[i]!) {
        this.kill(i);
        continue;
      }
      let vx = this.vx[i]!;
      let vy = this.vy[i]!;
      switch (this.kind[i]) {
        case K.ASH:
          vy += 70 * s * dt;
          vx *= 1 - 1.6 * dt;
          vy *= 1 - 1.1 * dt;
          this.x[i]! += Math.sin(life * 5 + this.a[i]!) * 12 * s * dt;
          this.rot[i]! += this.vr[i]! * dt;
          break;
        case K.SPARK:
          vy -= 46 * s * dt;
          vx *= 1 - 2.4 * dt;
          vy *= 1 - 2 * dt;
          break;
        case K.CHIP:
          vy += 430 * s * dt;
          vx *= 1 - 0.6 * dt;
          this.rot[i]! += this.vr[i]! * dt;
          break;
        case K.DRIP:
          vy += 520 * s * dt;
          break;
        case K.FEATHER:
          vy += 20 * s * dt;
          vy *= 1 - 2.6 * dt;
          vx *= 1 - 2 * dt;
          this.x[i]! += Math.sin(life * 3.2 + this.a[i]!) * 15 * s * dt;
          this.rot[i] = this.b[i]! + Math.sin(life * 4 + this.a[i]!) * 0.55;
          break;
        case K.LEAF:
          vy += 64 * s * dt;
          vy *= 1 - 2.4 * dt;
          vx *= 1 - 1.8 * dt;
          this.x[i]! += Math.sin(life * 4.4 + this.a[i]!) * 17 * s * dt;
          this.rot[i]! += this.vr[i]! * dt;
          break;
        case K.WISP:
          vy -= 28 * s * dt;
          vx *= 1 - 1.5 * dt;
          vy *= 1 - 0.8 * dt;
          this.size[i]! += 4.5 * s * dt;
          this.x[i]! += Math.sin(life * 3 + this.a[i]!) * 8 * s * dt;
          break;
        case K.DROP:
          vy += 820 * s * dt;
          if (vy > 0 && this.b[i]! > 0 && this.y[i]! + vy * dt >= this.a[i]!) {
            // 종이에 떨어졌다: 그 자리에 번진 점으로 남는다
            this.kind[i] = K.SPLAT;
            this.y[i] = this.a[i]!;
            this.life[i] = 0;
            this.max[i] = 0.9 + 0.3 * this.b[i]!;
            this.vx[i] = this.vy[i] = 0;
            this.size[i]! *= 1.35;
            continue;
          }
          break;
        case K.SPLAT:
          vx = vy = 0;
          break;
        case K.FLAME:
          vy -= 90 * s * dt;
          vx *= 1 - 3 * dt;
          break;
        case K.BIT:
          vy += (life < 0.3 ? -80 : 150) * s * dt;
          vx *= 1 - 1.4 * dt;
          vy *= 1 - 1.1 * dt;
          this.rot[i]! += this.vr[i]! * dt;
          break;
        case K.SPECK:
          vx *= 1 - 10 * dt;
          vy *= 1 - 10 * dt;
          break;
      }
      this.vx[i] = vx;
      this.vy[i] = vy;
      this.x[i]! += vx * dt;
      this.y[i]! += vy * dt;
    }
  }

  /** 종이 위에 머무는 것 (획보다 먼저 그린다: 붓이 지나가면 덮인다) */
  drawUnder(g: G2, colors: readonly string[]): void {
    if (this.n === 0) return;
    for (let pass = 0; pass < 2; pass++) {
      const slot = pass === 0 ? C.WET : C.SEAL;
      let any = false;
      for (let i = 0; i < this.n; i++) {
        const k = this.kind[i];
        if ((k !== K.SPLAT && k !== K.SPECK) || this.col[i] !== slot) continue;
        const t = this.life[i]! / this.max[i]!;
        const r = this.size[i]! * (t < 0.55 ? 1 : 1 - (t - 0.55) / 0.45);
        if (r <= 0.05) continue;
        if (!any) {
          g.beginPath();
          any = true;
        }
        g.moveTo(this.x[i]! + r, this.y[i]!);
        g.arc(this.x[i]!, this.y[i]!, r, 0, 6.2832);
      }
      if (any) {
        g.fillStyle = colors[slot]!;
        g.fill();
      }
    }
  }

  /** 날리는 것 */
  drawOver(g: G2, colors: readonly string[], B: Baked, reduce: boolean): void {
    if (this.n === 0) return;
    const n = this.n;
    const s = this.s;
    // 재·조각: 납작한 마름모. 사라질 때는 작아진다
    for (let slot = 0; slot < colors.length; slot++) {
      let any = false;
      for (let i = 0; i < n; i++) {
        if (this.kind[i] !== K.ASH || this.col[i] !== slot) continue;
        const t = this.life[i]! / this.max[i]!;
        const z = this.size[i]! * (1 - t * t * t);
        if (z < 0.08) continue;
        const r = this.rot[i]!;
        const cx = Math.cos(r) * z;
        const sy = Math.sin(r) * z;
        if (!any) {
          g.beginPath();
          any = true;
        }
        const x = this.x[i]!;
        const y = this.y[i]!;
        g.moveTo(x + cx, y + sy);
        g.lineTo(x - sy * 0.45, y + cx * 0.45);
        g.lineTo(x - cx, y - sy);
        g.lineTo(x + sy * 0.35, y - cx * 0.35);
        g.closePath();
      }
      if (any) {
        g.fillStyle = colors[slot]!;
        g.fill();
      }
    }
    // 얼음 조각: 모난 세모. 빛을 받는 면은 희다
    for (let pass = 0; pass < 2; pass++) {
      let any = false;
      for (let i = 0; i < n; i++) {
        if (this.kind[i] !== K.CHIP) continue;
        const r = this.rot[i]!;
        const lit = Math.cos(r * 1.7) > 0.6;
        if ((pass === 1) !== lit) continue;
        const t = this.life[i]! / this.max[i]!;
        const z = this.size[i]! * (t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3);
        if (z < 0.08) continue;
        if (!any) {
          g.beginPath();
          any = true;
        }
        const x = this.x[i]!;
        const y = this.y[i]!;
        g.moveTo(x + Math.cos(r) * z, y + Math.sin(r) * z);
        g.lineTo(x + Math.cos(r + 2.3) * z * 0.7, y + Math.sin(r + 2.3) * z * 0.7);
        g.lineTo(x + Math.cos(r + 3.9) * z * 0.85, y + Math.sin(r + 3.9) * z * 0.85);
        g.closePath();
      }
      if (any) {
        g.fillStyle = colors[pass === 1 ? C.P2 : C.P1]!;
        g.fill();
      }
    }
    // 금박: 뒤집힐 때마다 폭이 줄었다 늘고, 앞면이 빛을 받으면 반짝인다
    for (let pass = 0; pass < 3; pass++) {
      let any = false;
      for (let i = 0; i < n; i++) {
        if (this.kind[i] !== K.LEAF) continue;
        const f = Math.cos(this.rot[i]!);
        const bucket = f > 0.8 ? 2 : f > 0 ? 0 : 1;
        if (bucket !== pass) continue;
        const t = this.life[i]! / this.max[i]!;
        const z = this.size[i]! * (t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25);
        const w = z * Math.max(0.12, Math.abs(f));
        const h = z * 0.8;
        const tilt = this.a[i]! * 0.3;
        const ct = Math.cos(tilt);
        const st = Math.sin(tilt);
        if (!any) {
          g.beginPath();
          any = true;
        }
        const x = this.x[i]!;
        const y = this.y[i]!;
        g.moveTo(x - w * ct + h * st, y - w * st - h * ct);
        g.lineTo(x + w * ct + h * st, y + w * st - h * ct);
        g.lineTo(x + w * ct - h * st, y + w * st + h * ct);
        g.lineTo(x - w * ct - h * st, y - w * st + h * ct);
        g.closePath();
      }
      if (any) {
        g.fillStyle = colors[pass === 2 ? C.P3 : pass === 0 ? C.P1 : C.P2]!;
        g.fill();
      }
    }
    // 먹물 방울: 떨어지며 길어진다 / 튀는 먹
    for (let slot = 0; slot < colors.length; slot++) {
      let any = false;
      for (let i = 0; i < n; i++) {
        const k = this.kind[i];
        if ((k !== K.DRIP && k !== K.DROP) || this.col[i] !== slot) continue;
        const z = this.size[i]!;
        const len = k === K.DRIP ? Math.min(6 * this.s, Math.max(0, this.vy[i]!) * 0.022) : 0;
        if (!any) {
          g.beginPath();
          any = true;
        }
        const x = this.x[i]!;
        const y = this.y[i]!;
        g.moveTo(x + z, y - len * 0.5);
        g.ellipse(x, y - len * 0.5, z, z + len * 0.5, 0, 0, 6.2832);
      }
      if (any) {
        g.fillStyle = colors[slot]!;
        g.fill();
      }
    }
    // 타는 종이 조각: 종이 빛 몸에 불붙은 테
    let bits = false;
    for (let i = 0; i < n; i++) {
      if (this.kind[i] !== K.BIT) continue;
      const t = this.life[i]! / this.max[i]!;
      const z = this.size[i]! * (1 - t * t);
      if (z < 0.1) continue;
      if (!bits) {
        g.beginPath();
        bits = true;
      }
      const r = this.rot[i]!;
      const cx = Math.cos(r) * z;
      const sy = Math.sin(r) * z;
      const x = this.x[i]!;
      const y = this.y[i]!;
      g.moveTo(x + cx, y + sy);
      g.lineTo(x - sy * 0.7, y + cx * 0.7);
      g.lineTo(x - cx * 0.8, y - sy * 0.8);
      g.lineTo(x + sy * 0.5, y - cx * 0.5);
      g.closePath();
    }
    if (bits) {
      g.fillStyle = colors[C.PAPER]!;
      g.fill();
      g.strokeStyle = colors[C.FLAME]!;
      g.lineWidth = 0.55 * this.s;
      g.stroke();
    }
    // 깃털과 그림자 김: 그림 한 장씩 (돌려 찍는다. 변환은 setTransform 으로 바로 놓아 save/restore 를 줄인다)
    let turned = false;
    for (let i = 0; i < n; i++) {
      const k = this.kind[i];
      if (k !== K.FEATHER && k !== K.WISP) continue;
      if (!turned) {
        g.save();
        turned = true;
      }
      const t = this.life[i]! / this.max[i]!;
      if (k === K.FEATHER) {
        const img = B.feathers[this.col[i]! % B.feathers.length]!;
        // 그림은 깃 길이의 1.15 배 네모
        const z = this.size[i]! * 1.15;
        g.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
        g.translate(this.x[i]!, this.y[i]!);
        g.rotate(this.rot[i]!);
        g.drawImage(img, -z / 2, -z / 2, z, z);
        g.rotate(-this.rot[i]!);
        g.translate(-this.x[i]!, -this.y[i]!);
      } else {
        // 김: 날아가는 쪽으로 길게 늘어나고, 말리며, 흩어지며 옅어진다
        const vx = this.vx[i]!;
        const vy = this.vy[i]!;
        const sp = Math.sqrt(vx * vx + vy * vy);
        const ang = Math.atan2(vy, vx) + Math.sin(this.life[i]! * 5 + this.a[i]!) * 0.5 * (0.4 + t);
        const z = this.size[i]!;
        const len = z * (1.6 + Math.min(1.4, sp / (30 * s))) * (1 + 0.5 * t);
        const wid = z * (0.7 + 0.5 * t);
        g.globalAlpha = (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85) * 0.8;
        g.translate(this.x[i]!, this.y[i]!);
        g.rotate(ang);
        g.drawImage(B.wisp, -len * 0.8, -wid / 2, len, wid);
        g.rotate(-ang);
        g.translate(-this.x[i]!, -this.y[i]!);
      }
    }
    if (turned) g.restore();
    g.globalAlpha = 1;
    // 불티: 제 빛깔 그대로 찍는다 (더해 그리면 밤하늘 위에서 하얗게 바랜다)
    for (let pass = 0; pass < 2; pass++) {
      let any = false;
      for (let i = 0; i < n; i++) {
        if (this.kind[i] !== K.SPARK) continue;
        const young = this.life[i]! / this.max[i]! < 0.45;
        if ((pass === 0) !== young) continue;
        if (!any) {
          g.beginPath();
          any = true;
        }
        const x = this.x[i]!;
        const y = this.y[i]!;
        g.moveTo(x, y);
        g.lineTo(x - this.vx[i]! * 0.012, y - this.vy[i]! * 0.012);
      }
      if (any) {
        // 갓 튄 불티는 새벽빛, 식어 가는 불티는 감빛
        g.strokeStyle = colors[pass === 0 ? C.FLAME2 : C.FLAME]!;
        g.lineWidth = (pass === 0 ? 1.1 : 0.85) * this.s;
        g.lineCap = 'round';
        g.stroke();
      }
    }
    // 불꽃의 번짐 (더해서 그린다)
    g.globalCompositeOperation = 'lighter';
    const fire = reduce ? 0.55 : 1;
    for (let i = 0; i < n; i++) {
      if (this.kind[i] !== K.FLAME) continue;
      const t = this.life[i]! / this.max[i]!;
      const z = this.size[i]! * (1 - t * 0.6);
      g.globalAlpha = (1 - t) * 0.75 * fire;
      g.drawImage(B.fireGlow, this.x[i]! - z, this.y[i]! - z, z * 2, z * 2);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }
}
