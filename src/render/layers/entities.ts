/**
 * 몸 있는 것들: 그림자, 줍는 것, 소품, 닭, 밤손님, 아군.
 *
 * 닭은 구운 그림을 정수 자리에 그대로 찍는다(그림자까지 한 장에, 왼쪽을 볼 때는 뒤집어 둔 그림).
 * 우두머리와 큰 닭은 그림 창고가 한 장에 그때그때 다시 그려 주는 것을 찍고, 덧그림만 리그로 바로 그린다.
 * 발 높이 순으로 그려서 앞에 선 것이 뒤에 선 것을 가린다.
 */
import { clamp01, TAU } from '@/core/math';
import { Affixes, Bosses, Characters } from '@/sim/registry';
import type { Ally, Enemy, Player, Prop, WorldView } from '@/sim/types';
import type { Camera } from '../camera';
import { LAYER, type RenderLayer } from '../fx/api';
import type { ChickenPose, CreaturePose } from '../look';
import { P } from '../palette';
import type { PropRig } from '../rigs/api';
import { fallbackAlly, fallbackCreature, fallbackHeld, fallbackProp, warnMissing } from './fallback';
import { Kind, type Shared } from './shared';
import { idPhase, imgH, imgW, makeCanvas } from './util';

type G = CanvasRenderingContext2D;

/** 큰 닭은 굽지 않고 바로 그린다 */
const LIVE_SIZE = 96;
const GHOST_LIFE = 0.24;
const GHOST_GAP = 0.034;

interface Ghost {
  x: number;
  fy: number;
  facing: 1 | -1;
  aim: number;
  t: number;
}

interface PropSprite {
  img: HTMLCanvasElement;
  ox: number;
  oy: number;
}

/** 그림자를 같이 구운 닭 한 장. (x − ox, y − oy) 에 찍으면 발이 (x, y) 에 온다 */
interface Body {
  img: HTMLCanvasElement;
  ox: number;
  oy: number;
}

/** 그림자 구운 닭 그림을 다 합쳐 이만큼(픽셀)까지 둔다 */
const BODY_BUDGET = 14_000_000;

export interface EntityLayers {
  shadows: RenderLayer;
  entities: RenderLayer;
  /** 싸움터나 그림 창고가 바뀌었을 때: 구워 둔 그림과 잔상을 비운다 */
  reset(): void;
}

export function createEntityLayers(sh: Shared): EntityLayers {
  const propSprites = new Map<string, PropSprite>();
  const bodiesR = new Map<CanvasImageSource, Body>();
  const bodiesL = new Map<CanvasImageSource, Body>();
  let bodyPixels = 0;
  const ghosts = new Map<number, Ghost[]>();
  const ghostClock = new Map<number, number>();
  const chickenPose: ChickenPose = { anim: 'idle', t: 0, facing: 1, flash: 0, charge: 0 };
  const creaturePose: CreaturePose = { t: 0, move: 0, aim: 0, facing: 1, dash: 0, hurt: 0, downed: false, recoil: 0 };

  // ── 그림자와 줍는 것 ──────────────────────────────────────────────────────

  function drawShadows(g: G, world: WorldView, cam: Camera, alpha: number): void {
    g.setTransform(1, 0, 0, 1, 0, 0);
    const s = cam.scale;
    const items = sh.scene.items;
    for (let i = 0; i < items.length; i++) {
      const it = items[i]!;
      let r: number;
      if (it.kind === Kind.Enemy) {
        const e = it.ref as Enemy;
        if (e.elite || e.affixes.length > 0) drawAura(g, e, cam.dx(it.x), cam.dy(it.fy), s);
        // 땅을 딛고 선 닭의 그림자는 몸 그림에 같이 구워 둔다(한 번에 찍으려고). 여기서는 떠 있는 닭만
        if (!e.flying || e.spawnT > 0.3) continue;
        r = e.radius * e.scale * 0.7;
      } else if (it.kind === Kind.Player) {
        const p = it.ref as Player;
        r = p.radius * 0.92;
        drawFootRing(g, p, cam.dx(it.x), cam.dy(it.fy), s);
      } else if (it.kind === Kind.Ally) {
        r = (it.ref as Ally).radius * 0.8;
      } else {
        continue; // 소품의 그림자는 소품 그림에 같이 구워져 있다
      }
      const img = sh.shadows.get(r * s);
      g.drawImage(img, cam.dx(it.x) - (img.width >> 1), cam.dy(it.fy) - (img.height >> 1));
    }

    // 줍는 것: 바닥에 놓인 것이라 몸들보다 먼저 그린다
    const v = cam.view;
    const ps = world.pickups;
    const t = sh.time;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i]!;
      if (p.dead) continue;
      const x = p.px + (p.x - p.px) * alpha;
      const y = p.py + (p.y - p.py) * alpha;
      if (x < v.x0 - 24 || x > v.x1 + 24 || y < v.y0 - 24 || y > v.y1 + 40) continue;
      const sp = sh.pickups.get(p.kind, p.value, s);
      // 떨어질 때 한 번 튀고, 그다음엔 가만히 까딱인다. 끌려올 때는 곧장 온다
      let lift = 0;
      if (p.age < 0.32) lift = Math.sin((p.age / 0.32) * Math.PI) * 9;
      else if (p.towardId < 0) lift = 1.2 + Math.sin(t * 3.2 + idPhase(p.id) * TAU) * 1.4;
      const X = cam.dx(x);
      const Y = cam.dy(y);
      if (p.kind !== 'xp' && p.kind !== 'coin') {
        const shd = sh.shadows.get(sp.cx * 0.5);
        g.drawImage(shd, X - (shd.width >> 1), Y + Math.round(sp.cy * 0.42) - (shd.height >> 1));
      }
      g.drawImage(sp.img, X - sp.cx, Y - sp.cy - Math.round(lift * s));
    }
  }

  /** 수식어가 붙은 닭의 발밑 기운: 납작한 고리 두 겹 */
  function drawAura(g: G, e: Enemy, X: number, Y: number, s: number): void {
    let color: string | null = null;
    for (let i = 0; i < e.affixes.length; i++) {
      const a = Affixes.find(e.affixes[i]!)?.aura;
      if (a) {
        color = a.color;
        break;
      }
    }
    if (!color) {
      if (!e.elite) return;
      color = P.vermilion;
    }
    const r = e.radius * e.scale * 1.5 * s;
    const pulse = 0.5 + 0.5 * Math.sin(sh.time * 3.4 + e.id);
    g.fillStyle = color;
    g.globalAlpha = 0.16 + 0.08 * pulse;
    g.beginPath();
    g.ellipse(X, Y, r, r * 0.42, 0, 0, TAU);
    g.fill();
    g.globalAlpha = 0.75;
    g.strokeStyle = color;
    g.lineWidth = Math.max(1.5, 1.6 * s);
    g.setLineDash([5 * s, 4 * s]);
    g.lineDashOffset = -sh.time * 14 * s;
    g.beginPath();
    g.ellipse(X, Y, r, r * 0.42, 0, 0, TAU);
    g.stroke();
    g.setLineDash([]);
    g.globalAlpha = 1;
  }

  /** 밤손님 발밑의 옥색 고리: 무리 속에서 내 자리를 바로 찾게 한다 */
  function drawFootRing(g: G, p: Player, X: number, Y: number, s: number): void {
    const r = (p.radius + (p.local ? 8 : 6)) * s;
    g.beginPath();
    g.ellipse(X, Y, r, r * 0.42, 0, 0, TAU);
    if (p.local && !p.downed) {
      // 내 자리: 옥빛이 고인 바닥에 굵은 고리
      g.fillStyle = P.jade;
      g.globalAlpha = 0.2;
      g.fill();
      g.strokeStyle = P.black;
      g.globalAlpha = 0.55;
      g.lineWidth = Math.max(3, 4.6 * s);
      g.stroke();
    }
    g.lineWidth = Math.max(1.5, (p.local ? 2.6 : 1.6) * s);
    g.strokeStyle = p.downed ? P.ash : p.local ? P.jade : P.celadon;
    g.globalAlpha = p.local ? 1 : 0.65;
    g.stroke();
    if (p.shield > 0) {
      g.strokeStyle = P.ice;
      g.globalAlpha = 0.8;
      g.setLineDash([4 * s, 3 * s]);
      g.beginPath();
      g.ellipse(X, Y, r + 4 * s, (r + 4 * s) * 0.42, 0, 0, TAU);
      g.stroke();
      g.setLineDash([]);
    }
    g.globalAlpha = 1;
  }

  // ── 닭 ────────────────────────────────────────────────────────────────────

  /** 구운 닭 한 장 + 발밑 그림자를 한 그림으로. 원본 그림마다, 보는 쪽마다 하나 */
  function bodyOf(img: CanvasImageSource, flip: boolean, axPx: number, ayPx: number, rxPx: number): Body {
    const map = flip ? bodiesL : bodiesR;
    let b = map.get(img);
    if (b) return b;
    const w = imgW(img);
    const h = imgH(img);
    const shd = sh.shadows.get(rxPx);
    const sw = shd.width >> 1;
    const shh = shd.height >> 1;
    // 발(원점)에서 왼쪽·위·오른쪽·아래로 얼마나 뻗는가
    const ax = flip ? w - axPx : axPx;
    const left = Math.max(ax, sw);
    const right = Math.max(w - ax, sw);
    const top = Math.max(ayPx, shh);
    const bottom = Math.max(h - ayPx, shh);
    const c = makeCanvas(left + right, top + bottom);
    const cg = c.getContext('2d')!;
    cg.drawImage(shd, left - sw, top - shh);
    if (flip) {
      cg.setTransform(-1, 0, 0, 1, left - ax + w, top - ayPx);
      cg.drawImage(img, 0, 0);
    } else {
      cg.drawImage(img, left - ax, top - ayPx);
    }
    b = { img: c, ox: left, oy: top };
    map.set(img, b);
    bodyPixels += c.width * c.height;
    if (bodyPixels > BODY_BUDGET) {
      // 넘치면 통째로 비운다: 지금 화면에 있는 것만 다음 프레임에 다시 만들어진다
      bodiesL.clear();
      bodiesR.clear();
      bodyPixels = c.width * c.height;
      map.set(img, b);
    }
    return b;
  }

  function drawEnemy(g: G, e: Enemy, x: number, fy: number, cam: Camera): void {
    const s = cam.scale;
    const look = e.def.look;
    const X = cam.dx(x);
    let Y = cam.dy(fy);
    const fade = e.spawnT > 0 ? clamp01(1 - e.spawnT / 0.55) : 1;
    if (fade <= 0.02) return;
    if (fade < 1) g.globalAlpha = 0.25 + 0.75 * fade;
    const f = sh.bank.chicken(look, e.anim, e.animT, e.flashT > 0);
    const exact = e.scale === 1 && Math.abs(imgW(f.img) - f.w * s) < 1.01;
    const big = look.size > LIVE_SIZE || e.boss !== null;

    if (exact && !big && !e.flying && e.anim !== 'burrow') {
      // 가장 흔한 길: 그림자까지 구워 둔 한 장을 정수 자리에 찍는다
      const b = bodyOf(f.img, e.facing < 0, Math.round(f.ax * s), Math.round(f.ay * s), e.radius * 0.95 * s);
      g.drawImage(b.img, X - b.ox, Y - b.oy);
      if (fade < 1) g.globalAlpha = 1;
      return;
    }

    if (!e.flying && e.anim !== 'burrow' && e.spawnT <= 0.3) {
      const shd = sh.shadows.get(e.radius * e.scale * 0.95 * s);
      g.drawImage(shd, X - (shd.width >> 1), Y - (shd.height >> 1));
    }
    if (e.flying) Y -= Math.round((look.size * 0.42 + Math.sin(sh.time * 4 + e.id) * 2) * e.scale * s);

    if (big) {
      // 우두머리와 큰 닭: 그림 창고가 생김새마다 한 장을 두고 동작이 바뀔 때만 다시 그린다.
      // 그 한 장은 내용이 바뀌므로 뒤집은 그림을 따로 두지 않고 변환으로 뒤집는다
      const k = s * e.scale;
      const pose = chickenPose;
      pose.anim = e.anim;
      pose.t = e.animT;
      pose.facing = e.facing;
      pose.flash = clamp01(e.flashT / 0.1);
      pose.charge = e.crow;
      const overlayName = e.boss ? Bosses.find(e.boss.defId)?.overlay : undefined;
      const overlay = overlayName ? sh.rigs.bossOverlays[overlayName] : undefined;
      const phase = e.boss ? e.boss.phase : 0;
      if (overlay?.under) {
        g.setTransform(k * e.facing, 0, 0, k, X, Y);
        overlay.under(g, look, pose, sh.kit, phase);
      }
      if (!exact) {
        // 제 배율이 아닐 때(커졌다 작아지는 우두머리)는 늘린 그림이 뭉개지므로 리그로 바로 그린다
        g.setTransform(k * e.facing, 0, 0, k, X, Y);
        sh.rigs.drawChicken(g, look, pose);
      } else if (e.facing > 0) {
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.drawImage(f.img, X - Math.round(f.ax * s), Y - Math.round(f.ay * s));
      } else {
        g.setTransform(-1, 0, 0, 1, X + Math.round(f.ax * s), Y - Math.round(f.ay * s));
        g.drawImage(f.img, 0, 0);
      }
      if (overlay?.over) {
        g.setTransform(k * e.facing, 0, 0, k, X, Y);
        overlay.over(g, look, pose, sh.kit, phase);
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
    } else {
      let img = f.img;
      let ax = f.ax;
      if (e.facing < 0) {
        img = sh.flips.get(f.img);
        ax = f.w - f.ax;
      }
      if (exact) {
        g.drawImage(img, X - Math.round(ax * s), Y - Math.round(f.ay * s));
      } else {
        const k = s * e.scale;
        g.drawImage(img, X - Math.round(ax * k), Y - Math.round(f.ay * k), Math.round(f.w * k), Math.round(f.h * k));
      }
    }
    if (fade < 1) g.globalAlpha = 1;
  }

  // ── 밤손님 ────────────────────────────────────────────────────────────────

  function drawCreature(g: G, p: Player, X: number, Y: number, s: number, pose: CreaturePose): void {
    let rig = sh.rigs.creatures[p.charId];
    if (!rig) {
      warnMissing('creature', p.charId);
      rig = fallbackCreature;
    }
    let held = sh.rigs.held[p.weapon.defId];
    if (!held) {
      warnMissing('held', p.weapon.defId);
      held = fallbackHeld;
    }
    const f = pose.facing;
    const drawHeld = (): void => {
      if (pose.downed) return;
      const c = Math.cos(pose.aim);
      const sn = Math.sin(pose.aim);
      // 손 자리에서 조준 각도로. 왼쪽을 겨눌 때는 위아래를 뒤집어 연장이 거꾸로 서지 않게 한다
      const hx = X + rig!.hand.x * f * s;
      const hy = Y + rig!.hand.y * s;
      const flip = c < 0 ? -1 : 1;
      g.setTransform(c * s, sn * s, -sn * s * flip, c * s * flip, hx, hy);
      held!.draw(g, sh.kit, pose.t, pose.recoil, p.weapon.charge);
    };
    // 위쪽을 겨눌 때는 연장이 몸 뒤로 간다
    const behind = Math.sin(pose.aim) < -0.35;
    if (behind) drawHeld();
    g.setTransform(s * f, 0, 0, s, X, Y);
    rig.draw(g, pose, sh.kit);
    if (!behind) drawHeld();
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  function drawPlayer(g: G, p: Player, x: number, fy: number, cam: Camera, dt: number): void {
    const s = cam.scale;
    const pose = creaturePose;
    const dashTime = Characters.find(p.charId)?.dash.time ?? 0.2;
    pose.t = sh.time + p.slot * 0.37;
    pose.move = p.moveAmt;
    pose.aim = p.aim;
    pose.facing = p.facing;
    pose.dash = p.dashT > 0 ? Math.max(0.01, clamp01(1 - p.dashT / dashTime)) : 0;
    pose.hurt = p.hurtT;
    pose.downed = p.downed;
    pose.recoil = p.recoil;

    // 회피 잔상
    let trail = ghosts.get(p.slot);
    if (p.dashT > 0) {
      if (!trail) {
        trail = [];
        ghosts.set(p.slot, trail);
      }
      const clock = (ghostClock.get(p.slot) ?? 0) - dt;
      if (clock <= 0) {
        trail.push({ x, fy, facing: p.facing, aim: p.aim, t: GHOST_LIFE });
        ghostClock.set(p.slot, GHOST_GAP);
      } else {
        ghostClock.set(p.slot, clock);
      }
    } else {
      ghostClock.set(p.slot, 0);
    }
    if (trail && trail.length > 0) {
      const dashPose = pose.dash;
      const realFacing = pose.facing;
      const realAim = pose.aim;
      if (dashPose === 0) pose.dash = 0.6;
      for (let i = trail.length - 1; i >= 0; i--) {
        const gh = trail[i]!;
        gh.t -= dt;
        if (gh.t <= 0) {
          trail.splice(i, 1);
          continue;
        }
        g.globalAlpha = (gh.t / GHOST_LIFE) * 0.3;
        pose.facing = gh.facing;
        pose.aim = gh.aim;
        const rig = sh.rigs.creatures[p.charId] ?? fallbackCreature;
        g.setTransform(s * gh.facing, 0, 0, s, cam.dx(gh.x), cam.dy(gh.fy));
        rig.draw(g, pose, sh.kit);
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      pose.dash = dashPose;
      pose.facing = realFacing;
      pose.aim = realAim;
    }

    // 무적 중 깜빡임 (회피 중에는 잔상이 그 일을 한다)
    let a = 1;
    if (p.iframes > 0 && p.dashT <= 0 && !p.downed) {
      a = sh.settings().reduceFlash ? 0.72 : Math.floor(sh.time * 15) % 2 ? 0.42 : 0.92;
    }
    g.globalAlpha = a;
    drawCreature(g, p, cam.dx(x), cam.dy(fy), s, pose);
    g.globalAlpha = 1;
  }

  // ── 아군 ──────────────────────────────────────────────────────────────────

  function drawAlly(g: G, a: Ally, x: number, fy: number, cam: Camera): void {
    let rig = sh.rigs.allies[a.def.rig];
    if (!rig) {
      warnMissing('ally', a.def.rig);
      rig = fallbackAlly;
    }
    const pose = creaturePose;
    const speed = Math.hypot(a.vx, a.vy);
    pose.t = sh.time + idPhase(a.id) * 10;
    pose.move = clamp01(speed / 110);
    pose.aim = speed > 4 ? Math.atan2(a.vy, a.vx) : a.facing > 0 ? 0 : Math.PI;
    pose.facing = a.facing;
    pose.dash = 0;
    pose.hurt = 0;
    pose.downed = false;
    pose.recoil = a.anim === 'attack' ? clamp01(1 - a.animT / 0.2) : 0;
    const s = cam.scale;
    // 수명이 다해 가면 옅어진다
    if (a.life < 0.6) g.globalAlpha = clamp01(a.life / 0.6);
    g.setTransform(s * a.facing, 0, 0, s, cam.dx(x), cam.dy(fy));
    rig.draw(g, pose, sh.kit);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
  }

  // ── 소품 ──────────────────────────────────────────────────────────────────

  function propShadow(g: G, rig: PropRig): void {
    g.fillStyle = 'rgba(4,4,10,0.24)';
    g.beginPath();
    g.ellipse(0, 0, rig.w * 0.56, rig.w * 0.2, 0, 0, TAU);
    g.fill();
  }

  function drawProp(g: G, p: Prop, cam: Camera): void {
    let rig = sh.rigs.props[p.defId];
    if (!rig) {
      warnMissing('prop', p.defId);
      rig = fallbackProp;
    }
    const s = cam.scale;
    const variant = (Math.imul(p.id, 0x9e3779b1) >>> 28) % 6;
    const seed = variant + 1;
    const X = cam.dx(p.x);
    const Y = cam.dy(p.y);
    if (p.shake > 0.01) {
      g.setTransform(s, 0, 0, s, X, Y);
      propShadow(g, rig);
      rig.draw(g, sh.kit, seed, p.shake);
      g.setTransform(1, 0, 0, 1, 0, 0);
      return;
    }
    const key = `${p.defId}|${variant}`;
    let sp = propSprites.get(key);
    if (!sp) {
      const padX = rig.w * 0.3 + 10;
      const top = rig.h * 1.15 + 12;
      const bottom = rig.w * 0.26 + 8;
      const img = makeCanvas((rig.w + padX * 2) * s, (top + bottom) * s);
      const pg = img.getContext('2d')!;
      const ox = Math.round((rig.w / 2 + padX) * s);
      const oy = Math.round(top * s);
      pg.setTransform(s, 0, 0, s, ox, oy);
      propShadow(pg, rig);
      rig.draw(pg, sh.kit, seed, 0);
      sp = { img, ox, oy };
      propSprites.set(key, sp);
    }
    g.drawImage(sp.img, X - sp.ox, Y - sp.oy);
  }

  // ── 층 ────────────────────────────────────────────────────────────────────

  const shadows: RenderLayer = {
    order: LAYER.SHADOWS,
    space: 'screen',
    draw(g, world, cam, alpha) {
      drawShadows(g, world, cam, alpha);
    },
  };

  const entities: RenderLayer = {
    order: LAYER.ENTITIES,
    space: 'screen',
    draw(g, _world, cam, _alpha, dt) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      const items = sh.scene.items;
      for (let i = 0; i < items.length; i++) {
        const it = items[i]!;
        switch (it.kind) {
          case Kind.Enemy:
            drawEnemy(g, it.ref as Enemy, it.x, it.fy, cam);
            break;
          case Kind.Player:
            drawPlayer(g, it.ref as Player, it.x, it.fy, cam, dt);
            break;
          case Kind.Ally:
            drawAlly(g, it.ref as Ally, it.x, it.fy, cam);
            break;
          case Kind.Prop:
            drawProp(g, it.ref as Prop, cam);
            break;
        }
      }
    },
  };

  return {
    shadows,
    entities,
    reset() {
      propSprites.clear();
      bodiesR.clear();
      bodiesL.clear();
      bodyPixels = 0;
      ghosts.clear();
      ghostClock.clear();
    },
  };
}
