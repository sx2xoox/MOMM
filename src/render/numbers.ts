/**
 * 떠오르는 숫자와 짧은 글.
 *
 *  - 숫자는 글꼴에서 한 자씩 미리 그려 둔 것을 찍는다(프레임마다 글을 쓰지 않는다). 자리는 128개를 돌려쓴다.
 *  - 같은 닭을 잇달아 맞히면 숫자가 따로 솟지 않고 한 숫자에 더해진다 — 빠른 연장이 화면을 숫자로 덮지 않게.
 *  - 보통 타격은 청자색. 치명타는 크고 희며 작은 별표가 붙는다. 노랑은 쓰지 않는다(노랑은 주울 것이다).
 *  - 밤손님이 맞은 값은 종이색, 회복은 옥색.
 */
import type { WorldView } from '@/sim/types';
import type { Camera } from './camera';
import { TextPainter, type TextSprite, type TextStyle } from './hud/text';
import type { Color } from './look';
import { P } from './palette';

export type NumberStyle = 'hit' | 'crit' | 'heal' | 'hurt';

const STYLE_ID: Record<NumberStyle, number> = { hit: 0, crit: 1, heal: 2, hurt: 3 };
const STYLE_COUNT = 4;
/** 글자 크기 (720 높이 화면의 CSS 픽셀) · 색 · 수명 · 솟는 높이(월드 단위) · 앞에 붙는 표 */
const STYLES: ReadonlyArray<{ size: number; color: Color; life: number; rise: number; sign: string }> = [
  { size: 15, color: P.celadon, life: 0.62, rise: 26, sign: '' },
  { size: 21, color: P.white, life: 0.9, rise: 34, sign: '' },
  { size: 15, color: P.jade, life: 0.8, rise: 28, sign: '+' },
  { size: 16, color: P.paper, life: 0.8, rise: 24, sign: '-' },
];

const CAP = 128;
const TEXT_CAP = 24;
/** 이 시간 안에 같은 닭을 또 맞히면 한 숫자에 더한다 */
const MERGE_WINDOW = 0.4;
/** 숫자가 이만큼 떠 있으면 작은 타격은 새로 띄우지 않는다 */
const CROWDED = 100;
const MIN_CSS_PX = 11;
/**
 * 내 밤손님 둘레(월드 단위): 이 안에서 솟는 타격 숫자는 옅어진다. 붙어 싸울 때 숫자 더미가 내 몸과 날아드는 닭의 탄을
 * 덮지 않게. 반지름의 절반 안쪽은 NEAR_ALPHA, 바깥 끝은 그대로
 */
export const NEAR_R = 76;
export const NEAR_ALPHA = 0.18;

/** 내 밤손님 둘레에서 타격 숫자의 진하기 (d = 밤손님 가운데에서의 거리, r = NEAR_R 의 그 배율 값) */
export function nearFade(d: number, r: number): number {
  if (d >= r) return 1;
  const k = (d - r * 0.5) / (r * 0.5);
  if (k <= 0) return NEAR_ALPHA;
  return NEAR_ALPHA + (1 - NEAR_ALPHA) * k * k * (3 - 2 * k);
}

export interface FloatTextOpts {
  color?: Color;
  /** 글자 크기 (720 높이 화면의 CSS 픽셀, 기본 15) */
  size?: number;
  /** 떠 있는 시간(초, 기본 1.3) */
  life?: number;
  /** 이 밤손님(자리 번호)의 머리 위를 따라다닌다 */
  follow?: number;
}

interface Num {
  alive: boolean;
  style: number;
  value: number;
  x: number;
  y: number;
  drift: number;
  age: number;
  life: number;
  bump: number;
  target: number;
}

interface Txt {
  alive: boolean;
  str: string;
  x: number;
  y: number;
  age: number;
  life: number;
  follow: number;
  /** 같은 머리 위에 글이 겹칠 때 위로 밀린 칸 수 */
  lift: number;
  color: Color;
  size: number;
}

export class Floaters {
  /** 떠 있는 숫자 수 */
  count = 0;
  private nums: Num[] = [];
  private txts: Txt[] = [];
  private digits: Array<Array<TextSprite> | null> = new Array<Array<TextSprite> | null>(STYLE_COUNT).fill(null);
  private signs: Array<TextSprite | null> = new Array<TextSprite | null>(STYLE_COUNT).fill(null);
  private ember: HTMLCanvasElement | null = null;
  private px: number[] = new Array<number>(STYLE_COUNT).fill(0);
  private builtAt = -1;
  private builtScale = 0;
  private scratch = new Uint8Array(12);
  private seed = 0x51ed27;

  constructor(
    private painter: TextPainter,
    /** 글씨 배율 (설정의 글씨 크기) */
    private scale: () => number = () => 1,
  ) {
    for (let i = 0; i < CAP; i++) this.nums.push({ alive: false, style: 0, value: 0, x: 0, y: 0, drift: 0, age: 0, life: 1, bump: 0, target: -1 });
    for (let i = 0; i < TEXT_CAP; i++) {
      this.txts.push({ alive: false, str: '', x: 0, y: 0, age: 0, life: 1, follow: -1, lift: 0, color: P.paper, size: 15 });
    }
  }

  private rnd(): number {
    let s = this.seed;
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    this.seed = s;
    return (s >>> 0) / 4294967296;
  }

  /**
   * 숫자 하나. target 에 닭(또는 밤손님)의 id 를 주면 잇단 타격이 한 숫자로 모인다.
   * 치명타가 섞이면 모인 숫자가 치명타 꼴로 바뀐다.
   */
  number(x: number, y: number, value: number, style: NumberStyle, target = -1): void {
    if (!(value >= 0.5)) return;
    const sid = STYLE_ID[style];
    const nums = this.nums;
    const strike = sid <= 1;
    if (target >= 0) {
      for (let i = 0; i < CAP; i++) {
        const n = nums[i]!;
        if (!n.alive || n.target !== target || n.age > MERGE_WINDOW) continue;
        if (strike ? n.style > 1 : n.style !== sid) continue;
        n.value += value;
        if (sid === 1 && n.style === 0) {
          n.style = 1;
          n.life = STYLES[1]!.life;
        }
        n.age = Math.min(n.age, 0.09);
        n.bump = 1;
        n.x += (x - n.x) * 0.5;
        return;
      }
    }
    if (sid === 0 && this.count >= CROWDED) return;
    let slot: Num | null = null;
    let oldest: Num = nums[0]!;
    let worst = -1;
    for (let i = 0; i < CAP; i++) {
      const n = nums[i]!;
      if (!n.alive) {
        slot = n;
        break;
      }
      // 꽉 찼으면 가장 많이 스러진 보통 숫자를 내준다
      const gone = n.age / n.life - (n.style === 1 ? 0.5 : 0);
      if (gone > worst) {
        worst = gone;
        oldest = n;
      }
    }
    if (!slot) slot = oldest;
    else this.count++;
    const st = STYLES[sid]!;
    slot.alive = true;
    slot.style = sid;
    slot.value = value;
    slot.x = x + (this.rnd() - 0.5) * 10;
    slot.y = y;
    slot.drift = (this.rnd() - 0.5) * 16;
    slot.age = 0;
    slot.life = st.life;
    slot.bump = sid === 1 ? 1 : 0.6;
    slot.target = target;
  }

  /** 짧은 글 한 줄 */
  text(x: number, y: number, str: string, o?: FloatTextOpts): void {
    if (!str) return;
    const follow = o?.follow ?? -1;
    let slot: Txt | null = null;
    let oldest = this.txts[0]!;
    for (let i = 0; i < TEXT_CAP; i++) {
      const t = this.txts[i]!;
      if (!t.alive) {
        if (!slot) slot = t;
        continue;
      }
      // 같은 머리 위의 앞선 글은 한 칸 위로 민다
      if (follow >= 0 && t.follow === follow) t.lift++;
      if (t.age / t.life > oldest.age / oldest.life) oldest = t;
    }
    if (!slot) slot = oldest;
    slot.alive = true;
    slot.str = str;
    slot.x = x;
    slot.y = y;
    slot.age = 0;
    slot.life = o?.life ?? 1.3;
    slot.follow = follow;
    slot.lift = 0;
    slot.color = o?.color ?? P.paper;
    slot.size = o?.size ?? 15;
  }

  update(dt: number): void {
    if (dt === 0) return;
    let live = 0;
    for (let i = 0; i < CAP; i++) {
      const n = this.nums[i]!;
      if (!n.alive) continue;
      n.age += dt;
      if (n.age >= n.life) {
        n.alive = false;
        continue;
      }
      n.bump = Math.max(0, n.bump - dt * 7.5);
      live++;
    }
    this.count = live;
    for (let i = 0; i < TEXT_CAP; i++) {
      const t = this.txts[i]!;
      if (!t.alive) continue;
      t.age += dt;
      if (t.age >= t.life) t.alive = false;
    }
  }

  clear(): void {
    for (let i = 0; i < CAP; i++) this.nums[i]!.alive = false;
    for (let i = 0; i < TEXT_CAP; i++) this.txts[i]!.alive = false;
    this.count = 0;
  }

  /** 화면 배율에 맞춘 글자 크기(기기 픽셀). 좁은 화면에서도 읽을 수 있는 크기 아래로는 내려가지 않는다 */
  private pxOf(base: number, cam: Camera): number {
    return Math.round(Math.max(base * cam.zoom, MIN_CSS_PX * (base / 15)) * cam.dpr * this.scale());
  }

  private build(cam: Camera): void {
    const key = cam.scale * 1000 + this.scale();
    if (this.builtAt === this.painter.version && this.builtScale === key) return;
    this.builtAt = this.painter.version;
    this.builtScale = key;
    for (let s = 0; s < STYLE_COUNT; s++) {
      const st = STYLES[s]!;
      const size = this.pxOf(st.size, cam);
      this.px[s] = size;
      const style: TextStyle = {
        role: 'num',
        size,
        weight: 600,
        color: st.color,
        outline: P.black,
        outlineWidth: Math.max(2, size * 0.17),
      };
      const row: TextSprite[] = [];
      for (let d = 0; d < 10; d++) row.push(this.painter.sprite(String(d), style));
      this.digits[s] = row;
      this.signs[s] = st.sign ? this.painter.sprite(st.sign, style) : null;
    }
    // 치명타의 불티: 먹 테를 두른 흰 불티 하나와 그 아래로 처진 작은 티 하나 (아이콘의 glints 와 같은 말).
    // 네 갈래 반짝임(✦)은 흔한 "마법" 표시라 쓰지 않는다
    const R = Math.max(5, Math.round(this.px[1]! * 0.42));
    const c = document.createElement('canvas');
    c.width = c.height = R * 2 + 6;
    const g = c.getContext('2d')!;
    g.translate(R + 3, R + 3);
    const blots: [number, number, number][] = [
      [-R * 0.12, -R * 0.18, R * 0.56],
      [R * 0.52, R * 0.5, R * 0.26],
    ];
    g.fillStyle = P.black;
    for (const [x, y, r] of blots) {
      g.beginPath();
      g.arc(x, y, r + Math.max(1.5, R * 0.22), 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = P.white;
    for (const [x, y, r] of blots) {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    this.ember = c;
  }

  /** g 의 변환은 단위행렬(기기 픽셀)이어야 한다 */
  draw(g: CanvasRenderingContext2D, cam: Camera, world: WorldView, alpha: number): void {
    const s = cam.scale;
    const tx = cam.tx;
    const ty = cam.ty;
    const W = cam.screenW * cam.dpr;
    const H = cam.screenH * cam.dpr;
    if (this.count > 0) {
      this.build(cam);
      // 내 밤손님의 몸 가운데 (기기 픽셀)
      let lx = Number.NaN;
      let ly = Number.NaN;
      const ps = world.players;
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i]!;
        if (!p.local || !p.alive) continue;
        lx = (p.px + (p.x - p.px) * alpha) * s + tx;
        ly = (p.py + (p.y - p.py) * alpha - p.radius) * s + ty;
        break;
      }
      const nearR = NEAR_R * s;
      const buf = this.scratch;
      for (let i = 0; i < CAP; i++) {
        const n = this.nums[i]!;
        if (!n.alive) continue;
        const st = STYLES[n.style]!;
        const t = n.age / n.life;
        const up = 1 - (1 - t) * (1 - t);
        const X = (n.x + n.drift * t) * s + tx;
        const Y = (n.y - st.rise * up) * s + ty;
        if (X < -80 || Y < -40 || X > W + 80 || Y > H + 40) continue;
        const row = this.digits[n.style]!;
        // 자릿수를 뒤에서부터 뽑는다 (글을 만들지 않으려고)
        let v = Math.min(9_999_999, Math.round(n.value));
        let len = 0;
        do {
          buf[len++] = v % 10;
          v = (v / 10) | 0;
        } while (v > 0);
        const sc = 1 + 0.32 * n.bump * n.bump;
        let fade = t > 0.74 ? (1 - t) / 0.26 : 1;
        // 닭을 친 숫자만 (내가 맞은 값 · 회복은 내 머리 위에 그대로)
        if (n.style <= 1 && !Number.isNaN(lx)) fade *= nearFade(Math.hypot(X - lx, Y - ly), nearR);
        const sign = this.signs[n.style];
        let width = 0;
        for (let d = 0; d < len; d++) width += row[buf[d]!]!.w;
        if (sign) width += sign.w;
        const ember = n.style === 1 ? this.ember : null;
        if (ember) width += ember.width * 0.8;
        g.globalAlpha = fade;
        let cx = X - (width * sc) / 2;
        if (ember) {
          const d = ember.width * sc;
          g.drawImage(ember, Math.round(cx - d * 0.12), Math.round(Y - d * 0.56), d, d);
          cx += ember.width * 0.8 * sc;
        }
        if (sign) {
          this.blit(g, sign, cx, Y, sc);
          cx += sign.w * sc;
        }
        for (let d = len - 1; d >= 0; d--) {
          const sp = row[buf[d]!]!;
          this.blit(g, sp, cx, Y, sc);
          cx += sp.w * sc;
        }
      }
      g.globalAlpha = 1;
    }

    for (let i = 0; i < TEXT_CAP; i++) {
      const t = this.txts[i]!;
      if (!t.alive) continue;
      let wx = t.x;
      let wy = t.y;
      if (t.follow >= 0) {
        const p = world.getPlayer(t.follow);
        if (p) {
          wx = p.px + (p.x - p.px) * alpha;
          wy = p.py + (p.y - p.py) * alpha - 34;
        }
      }
      const k = t.age / t.life;
      const size = this.pxOf(t.size, cam);
      const style: TextStyle = FLOAT_STYLE;
      style.size = size;
      style.color = t.color;
      style.outlineWidth = Math.max(2, size * 0.18);
      const rise = (1 - Math.pow(1 - Math.min(1, t.age / 0.25), 3)) * 10 + t.lift * 20;
      const X = wx * s + tx;
      const Y = (wy - rise) * s + ty;
      if (X < -200 || Y < -40 || X > W + 200 || Y > H + 40) continue;
      g.globalAlpha = k > 0.8 ? (1 - k) / 0.2 : 1;
      this.painter.draw(g, t.str, X, Y, style, 0.5);
    }
    g.globalAlpha = 1;
  }

  private blit(g: CanvasRenderingContext2D, sp: TextSprite, x: number, y: number, sc: number): void {
    if (sc === 1) g.drawImage(sp.img, Math.round(x) - sp.ox, Math.round(y) - sp.oy);
    else g.drawImage(sp.img, x - sp.ox * sc, y - sp.oy * sc, sp.img.width * sc, sp.img.height * sc);
  }
}

/** 머리 위 글의 꼴. 크기와 색은 그릴 때마다 채운다(같은 물건을 돌려쓴다) */
const FLOAT_STYLE: TextStyle = { role: 'read', size: 15, weight: 700, color: P.paper, outline: P.black, outlineWidth: 3 };
