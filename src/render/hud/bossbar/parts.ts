/**
 * 체력바 둘레의 작은 것들: 재, 불티, 얼음 조각, 흐르는 먹, 깃털, 금박, 그림자 김, 붓이 튀긴 먹방울, 타는 종이 조각.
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
      // 먹방울이 떨어질 자리, 흐르는 먹이 멈출 종이 끝
      const k = this.kind[i];
      if (k === K.DROP) {
        this.a[i] = ny + (this.a[i]! - oy) * ky;
        this.rot[i] = nx + (this.rot[i]! - ox) * kx;
      } else if (k === K.DRIP && this.a[i]! > 0) {
        this.a[i] = ny + (this.a[i]! - oy) * ky;
      }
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
        case K.DRIP: {
          // 먹은 종이를 타고 끈끈하게 흘러내려 종이 아래 끝(a)에 맺힌다. 허공으로 떨어지지 않는다
          const floor = this.a[i]!;
          if (floor > 0 && this.y[i]! >= floor) {
            this.y[i] = floor;
            vx = vy = 0;
          } else {
            vy += 520 * s * dt;
            if (vy > 70 * s) vy = 70 * s;
            vx *= 1 - 6 * dt;
            if (floor > 0 && this.y[i]! + vy * dt > floor) vy = (floor - this.y[i]!) / Math.max(dt, 1e-4);
          }
          break;
        }
        case K.FEATHER:
          // 위로 떠오르는 힘이 조금 남는다 (종이 위에 내려앉지 않고 빠져나간다)
          vy -= 12 * s * dt;
          vy *= 1 - 1.6 * dt;
          vx *= 1 - 1.2 * dt;
          this.x[i]! += Math.sin(life * 3.2 + this.a[i]!) * 15 * s * dt;
          this.rot[i] = this.b[i]! + Math.sin(life * 4 + this.a[i]!) * 0.55;
          break;
        case K.LEAF:
          // 금박은 가볍지만 종이 위에 떠 있지 않는다: 팔랑이며 종이 아래로 떨어져 나간다
          vy += 150 * s * dt;
          vy *= 1 - 2 * dt;
          vx *= 1 - 1.8 * dt;
          this.x[i]! += Math.sin(life * 4.4 + this.a[i]!) * 17 * s * dt;
          this.rot[i]! += this.vr[i]! * dt;
          break;
        case K.WISP:
          vy -= 30 * s * dt;
          vx *= 1 - 1.5 * dt;
          vy *= 1 - 0.8 * dt;
          this.size[i]! += 5 * s * dt;
          this.x[i]! += Math.sin(life * 2.4 + this.a[i]!) * 7 * s * dt;
          break;
        case K.DROP:
          vy += 820 * s * dt;
          if (this.b[i]! > 0 && life >= this.b[i]!) {
            // 종이에 떨어졌다: 겨눈 자리(rot, a)에 번진 점으로 남는다. 날아온 쪽으로 잔방울이 튄다
            const lx = this.rot[i]!;
            this.kind[i] = K.SPLAT;
            this.rot[i] = Math.atan2(vy, vx);
            this.x[i] = lx;
            this.y[i] = this.a[i]!;
            this.life[i] = 0;
            this.max[i] = this.vr[i]! > 0 ? this.vr[i]! : 1;
            this.vx[i] = this.vy[i] = 0;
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

  /** 종이 위에 머무는 붉은 먹 부스러기 (획보다 먼저 그린다: 붓이 지나가면 덮인다) */
  drawUnder(g: G2, colors: readonly string[]): void {
    if (this.n === 0) return;
    let any = false;
    for (let i = 0; i < this.n; i++) {
      if (this.kind[i] !== K.SPECK || this.col[i] !== C.SEAL) continue;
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
      g.fillStyle = colors[C.SEAL]!;
      g.fill();
    }
  }

  /**
   * 붓끝이 튀긴 먹방울: 나는 동안은 짧은 줄, 떨어진 뒤에는 번진 점 하나와 날아온 쪽으로 튄 잔방울 둘.
   * 획 위에 그린다 (붓이 그 자리를 지나가도 갓 떨어진 먹은 조금 더 짙게 남았다가 마른다)
   */
  drawSplats(g: G2, colors: readonly string[]): void {
    if (this.n === 0) return;
    g.lineCap = 'round';
    for (let i = 0; i < this.n; i++) {
      const k = this.kind[i];
      if (k !== K.DROP && k !== K.SPLAT) continue;
      const x = this.x[i]!;
      const y = this.y[i]!;
      const r = this.size[i]!;
      const col = colors[this.col[i]!]!;
      if (k === K.DROP) {
        // 나는 방울: 날아가는 쪽으로 조금 늘어난 물방울 (꼬리는 방울 지름의 1.2배를 넘지 않는다)
        const vx = this.vx[i]!;
        const vy = this.vy[i]!;
        const v = Math.sqrt(vx * vx + vy * vy);
        const back = v > 1 ? Math.min(0.006 * v, 2.4 * r) / v : 0;
        g.globalAlpha = 1;
        g.strokeStyle = col;
        g.lineWidth = r * 2;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x - vx * back, y - vy * back);
        g.stroke();
        continue;
      }
      const t = this.life[i]! / this.max[i]!;
      const a = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
      if (a <= 0.01) continue;
      const dir = this.rot[i]!;
      const cx = Math.cos(dir);
      const sy = Math.sin(dir);
      g.fillStyle = col;
      // 종이로 번진 둘레
      g.globalAlpha = a * 0.22;
      g.beginPath();
      g.arc(x, y, r * 1.9, 0, 6.2832);
      g.fill();
      g.globalAlpha = a;
      g.beginPath();
      g.ellipse(x, y, r * 1.3, r * 1.02, dir, 0, 6.2832);
      const j = (this.vr[i]! * 7.3) % 1;
      const ox = -sy * (j - 0.5) * r;
      const oy = cx * (j - 0.5) * r;
      g.moveTo(x + cx * r * 2.5 + ox + r * 0.5, y + sy * r * 2.5 + oy);
      g.arc(x + cx * r * 2.5 + ox, y + sy * r * 2.5 + oy, r * 0.5, 0, 6.2832);
      g.moveTo(x + cx * r * 3.9 - ox + r * 0.32, y + sy * r * 3.9 - oy);
      g.arc(x + cx * r * 3.9 - ox, y + sy * r * 3.9 - oy, r * 0.32, 0, 6.2832);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  /** 날리는 것 */
  drawOver(g: G2, colors: readonly string[], B: Baked, reduce: boolean): void {
    if (this.n === 0) return;
    const n = this.n;
    const s = this.s;
    // 재·조각: 납작한 마름모가 떨어지며 뒤집힌다 (말린 종잇조각처럼 폭이 줄었다 는다). 사라질 때는 작아진다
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
        const flip = 0.35 + 0.85 * Math.abs(Math.cos(this.life[i]! * 6.5 + this.a[i]!));
        if (!any) {
          g.beginPath();
          any = true;
        }
        const x = this.x[i]!;
        const y = this.y[i]!;
        g.moveTo(x + cx, y + sy);
        g.lineTo(x - sy * 0.5 * flip, y + cx * 0.5 * flip);
        g.lineTo(x - cx, y - sy);
        g.lineTo(x + sy * 0.38 * flip, y - cx * 0.38 * flip);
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
    // 금박: 얇고 들쭉날쭉한 조각이 뒤집히며 폭이 줄었다 는다. 앞면이 빛 쪽으로 똑바로 설 때 한 번 번쩍인다
    for (let pass = 0; pass < 3; pass++) {
      let any = false;
      for (let i = 0; i < n; i++) {
        if (this.kind[i] !== K.LEAF) continue;
        const f = Math.cos(this.rot[i]!);
        const bucket = f > 0.985 ? 2 : f > 0 ? 0 : 1;
        if (bucket !== pass) continue;
        const t = this.life[i]! / this.max[i]!;
        const z = this.size[i]! * (t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4) * (bucket === 2 ? 1.2 : 1);
        if (z < 0.08) continue;
        const w = z * Math.max(0.1, Math.abs(f));
        const h = z * 0.42;
        const tilt = this.a[i]! * 0.6;
        const ct = Math.cos(tilt);
        const st = Math.sin(tilt);
        // 조각마다 다른 꼴 (b = 0..1 씨앗)
        const q = this.b[i]!;
        const j0 = 0.65 + 0.35 * ((q * 7.13) % 1);
        const j1 = 0.7 + 0.5 * ((q * 13.7) % 1);
        const j2 = 0.7 + 0.35 * ((q * 29.3) % 1);
        const j3 = 0.6 + 0.5 * ((q * 41.9) % 1);
        if (!any) {
          g.beginPath();
          any = true;
        }
        const x = this.x[i]!;
        const y = this.y[i]!;
        // 마름모를 비튼 네 꼭짓점 (u 는 뒤집히는 축, v 는 그 직각)
        let u = -w * j0;
        let v = -h * 0.25;
        g.moveTo(x + u * ct - v * st, y + u * st + v * ct);
        u = w * 0.25;
        v = -h * j1;
        g.lineTo(x + u * ct - v * st, y + u * st + v * ct);
        u = w * j2;
        v = h * 0.3;
        g.lineTo(x + u * ct - v * st, y + u * st + v * ct);
        u = -w * 0.3;
        v = h * j3;
        g.lineTo(x + u * ct - v * st, y + u * st + v * ct);
        g.closePath();
      }
      if (any) {
        g.fillStyle = colors[pass === 2 ? C.P3 : pass === 0 ? C.P1 : C.P2]!;
        g.fill();
      }
    }
    // 흐르는 먹: 흐르는 동안은 길쭉하고, 종이 끝에 맺히면 둥근 방울. 끝에 가서 줄어든다
    for (let slot = 0; slot < colors.length; slot++) {
      let any = false;
      for (let i = 0; i < n; i++) {
        if (this.kind[i] !== K.DRIP || this.col[i] !== slot) continue;
        const t = this.life[i]! / this.max[i]!;
        const z = this.size[i]! * (t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3);
        if (z < 0.08) continue;
        const len = Math.min(6 * this.s, Math.max(0, this.vy[i]!) * 0.03);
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
        g.globalAlpha = t < 0.45 ? 1 : 1 - (t - 0.45) / 0.55;
        g.translate(this.x[i]!, this.y[i]!);
        g.rotate(this.rot[i]!);
        g.drawImage(img, -z / 2, -z / 2, z, z);
        g.rotate(-this.rot[i]!);
        g.translate(-this.x[i]!, -this.y[i]!);
      } else {
        // 김: 오르는 쪽으로 조금만 늘어나고, 부풀며 흔들리고, 흩어지며 옅어진다 (길게 늘이면 풀잎처럼 보인다)
        const vx = this.vx[i]!;
        const vy = this.vy[i]!;
        const sp = Math.sqrt(vx * vx + vy * vy);
        const ang = Math.atan2(vy, vx) + Math.sin(this.life[i]! * 3.2 + this.a[i]!) * 0.45 * (0.4 + t);
        const z = this.size[i]!;
        const len = z * (1.35 + 0.35 * Math.min(1, sp / (40 * s))) * (1 + 0.5 * t);
        const wid = z * (0.95 + 0.75 * t);
        g.globalAlpha = (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85) * 0.9;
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
