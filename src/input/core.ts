/**
 * 입력의 속. 장치에서 온 날것(키 누름, 커서 자리, 패드 상태, 화면 막대)을 받아 틱마다 InputFrame 하나로 모은다.
 * DOM 을 모른다 — 이벤트는 src/input/index.ts 가 옮겨 준다. 시간은 밖에서 ms 로 받는다.
 */
import { MOUSE_AIM_HOLD_MS, resolveAim } from './aim';
import type { AimSources, AimState } from './aim';
import { diffMouseMask, isAction, isBound, isHeld, isPageKey } from './bindings';
import { Latch, MenuRepeat, Press } from './edges';
import { clampLength, digitalMove } from './maths';
import type { Vec2 } from './maths';
import { STICK_FIRE_ON, clearPadState, emptyPadState, readPad } from './pad';
import type { PadLike } from './pad';
import { EMPTY_INPUT } from './types';
import type { AimContext, InputDevice, InputFrame, InputOptions, MenuDir, MenuEvent } from './types';

export interface CoreHooks {
  onDevice(device: InputDevice): void;
  onDetail(held: boolean): void;
  onMenu(e: MenuEvent, from: InputDevice): void;
}

export type EdgeAction = 'dash' | 'skill' | 'interact';

/** 다른 장치를 쓰다가 마우스를 이만큼(px) 움직이면 키보드·마우스로 돌아온 것으로 친다 */
export const MOUSE_WAKE_PX = 8;

const DIRS: readonly MenuDir[] = ['up', 'down', 'left', 'right'];

export class InputCore {
  device: InputDevice;
  enabled = true;

  /** 누르고 있는 키와 마우스 단추 (code) */
  private readonly held = new Set<string>();
  private mouseMask = 0;
  private readonly dash = new Latch();
  private readonly skill = new Latch();
  private readonly interact = new Latch();

  private cursorKnown = false;
  private cursorX = 0;
  private cursorY = 0;
  private cursorMovedAt = -Infinity;
  private mouseWake = 0;

  private readonly pad = emptyPadState();
  private padLive = false;
  private padMenuDir: MenuDir | null = null;
  private readonly pDash = new Press();
  private readonly pSkill = new Press();
  private readonly pInteract = new Press();
  private readonly pPause = new Press();
  private readonly pOk = new Press();
  private readonly pBack = new Press();
  private readonly repeat = new MenuRepeat();
  /** 메뉴가 열릴 때 밀고 있던 막대는 한 번 놓아야 방향으로 친다 */
  private menuArmed = false;
  /** 메뉴가 열린 뒤에 새로 누른 키 (그 전부터 누르고 있던 키의 되풀이는 버린다) */
  private readonly menuKeys = new Set<string>();

  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchAimX = 0;
  private touchAimY = 0;
  private touchAimMag = 0;
  private touchAimHeld = false;
  private touchDetail = false;

  private detail = false;
  private readonly aim: AimState = { angle: EMPTY_INPUT.aim, dist: EMPTY_INPUT.aimDist };
  private readonly v: Vec2 = { x: 0, y: 0 };
  private readonly src: AimSources = {
    device: 'keyboard',
    autoAim: false,
    cursorKnown: false,
    cursorX: 0,
    cursorY: 0,
    cursorFresh: false,
    stickX: 0,
    stickY: 0,
    stickPushed: false,
    stickMag: 0,
    moveX: 0,
    moveY: 0,
  };

  constructor(
    private readonly opts: InputOptions,
    private readonly hooks: CoreHooks,
    device: InputDevice = 'keyboard',
  ) {
    this.device = device;
  }

  // ── 키보드 ─────────────────────────────────────────────────────────────────

  /** 키를 눌렀다. 돌려주는 값이 true 면 브라우저의 기본 동작을 막아야 한다 */
  keyDown(code: string, repeat: boolean): boolean {
    this.use('keyboard');
    return this.codeDown(code, repeat);
  }

  /** 키를 뗐다. 돌려주는 값은 keyDown 과 같은 뜻 */
  keyUp(code: string): boolean {
    return this.codeUp(code);
  }

  private codeDown(code: string, repeat: boolean): boolean {
    const keys = this.opts.keys();
    // 되풀이 누름도 "누르고 있다"의 증거다: 창이 뒤로 갔다 와도 누르고 있던 키가 다시 잡힌다
    this.held.add(code);
    if (isAction(keys, 'detail', code)) this.syncDetail();

    if (!this.enabled) {
      if (isPageKey(code)) return false;
      if (repeat && !this.menuKeys.has(code)) return false;
      for (const dir of DIRS) {
        if (!isAction(keys, dir, code)) continue;
        this.menuKeys.add(code);
        this.hooks.onMenu(dir, 'keyboard');
        return true;
      }
      if (!repeat && isAction(keys, 'pause', code)) {
        this.hooks.onMenu('pause', 'keyboard');
        return true;
      }
      return false;
    }

    if (!isBound(keys, code)) return false;
    if (!repeat) {
      if (isAction(keys, 'dash', code)) this.dash.set();
      if (isAction(keys, 'skill', code)) this.skill.set();
      if (isAction(keys, 'interact', code)) this.interact.set();
      if (isAction(keys, 'pause', code)) this.hooks.onMenu('pause', 'keyboard');
    }
    return true;
  }

  private codeUp(code: string): boolean {
    this.held.delete(code);
    this.menuKeys.delete(code);
    const keys = this.opts.keys();
    if (isAction(keys, 'detail', code)) this.syncDetail();
    return this.enabled && isBound(keys, code);
  }

  // ── 마우스 ─────────────────────────────────────────────────────────────────

  /** 커서 자리(게임 요소 기준 CSS 픽셀) */
  mouseMove(x: number, y: number, now: number): void {
    if (!this.cursorKnown) {
      this.cursorKnown = true;
      this.cursorX = x;
      this.cursorY = y;
      this.cursorMovedAt = now;
      return;
    }
    const moved = Math.hypot(x - this.cursorX, y - this.cursorY);
    if (moved < 0.5) return;
    this.cursorX = x;
    this.cursorY = y;
    this.cursorMovedAt = now;
    if (this.device !== 'keyboard') {
      this.mouseWake += moved;
      if (this.mouseWake >= MOUSE_WAKE_PX) this.use('keyboard');
    }
  }

  /** 지금 눌려 있는 마우스 단추 전부(PointerEvent.buttons). 메뉴 중에는 누름을 받지 않는다 */
  mouseButtons(mask: number): void {
    const next = this.enabled ? mask : 0;
    if (next === this.mouseMask) return;
    const before = this.mouseMask;
    this.mouseMask = next;
    if (next & ~before) this.use('keyboard');
    diffMouseMask(
      before,
      next,
      (code) => this.codeDown(code, false),
      (code) => this.codeUp(code),
    );
  }

  /** 마우스 단추를 하나라도 누르고 있는가 (게임 요소에서 시작한 누름만 센다) */
  get mouseDown(): boolean {
    return this.mouseMask !== 0;
  }

  // ── 패드 ───────────────────────────────────────────────────────────────────

  /** 패드를 한 번 읽는다. 패드가 없으면 null */
  padUpdate(pad: PadLike | null, now: number): void {
    const st = this.pad;
    if (!pad) {
      if (!this.padLive) return;
      this.padLive = false;
      clearPadState(st);
      this.padMenuDir = null;
      this.pDash.reset();
      this.pSkill.reset();
      this.pInteract.reset();
      this.pPause.reset();
      this.pOk.reset();
      this.pBack.reset();
      this.repeat.reset();
      this.syncDetail();
      return;
    }
    this.padLive = true;
    readPad(pad, st, this.padMenuDir);
    this.padMenuDir = st.menuDir;
    if (st.active) this.use('gamepad');
    this.syncDetail();

    // 누름은 싸움 중이든 메뉴 중이든 이어서 본다: 메뉴에서 누른 A 가 싸움으로 넘어가 회피가 되지 않게
    const dash = this.pDash.update(st.dash);
    const skill = this.pSkill.update(st.skill);
    const interact = this.pInteract.update(st.interact);
    const pause = this.pPause.update(st.pause);
    const ok = this.pOk.update(st.ok);
    const back = this.pBack.update(st.back);

    if (pause) this.hooks.onMenu('pause', 'gamepad');
    if (this.enabled) {
      if (dash) this.dash.set();
      if (skill) this.skill.set();
      if (interact) this.interact.set();
      return;
    }
    if (ok) this.hooks.onMenu('ok', 'gamepad');
    if (back) this.hooks.onMenu('back', 'gamepad');
    if (st.menuDir === null) this.menuArmed = true;
    const dir = this.menuArmed ? this.repeat.update(st.menuDir, now) : null;
    if (dir) this.hooks.onMenu(dir, 'gamepad');
  }

  // ── 터치 ───────────────────────────────────────────────────────────────────

  /** 손가락이 화면에 닿았다 */
  touchBegan(): void {
    this.use('touch');
  }

  /** 왼쪽 화면 막대 (사각지대를 지난 값) */
  touchMove(x: number, y: number): void {
    this.touchMoveX = x;
    this.touchMoveY = y;
  }

  /** 오른쪽 화면 막대. held = 손가락이 닿아 있다(닿아 있는 동안 쏜다) */
  touchAim(x: number, y: number, mag: number, held: boolean): void {
    this.touchAimX = x;
    this.touchAimY = y;
    this.touchAimMag = mag;
    this.touchAimHeld = held;
  }

  /** 화면 단추를 눌렀다 */
  press(action: EdgeAction, from: InputDevice): void {
    this.use(from);
    if (!this.enabled) return;
    if (action === 'dash') this.dash.set();
    else if (action === 'skill') this.skill.set();
    else this.interact.set();
  }

  /** 화면의 멈춤 단추 */
  pause(from: InputDevice): void {
    this.use(from);
    this.hooks.onMenu('pause', from);
  }

  setTouchDetail(on: boolean): void {
    this.touchDetail = on;
    this.syncDetail();
  }

  // ── 공통 ───────────────────────────────────────────────────────────────────

  /** 키와 마우스 단추를 전부 놓는다 (떼는 신호를 놓쳤을 수 있을 때) */
  releaseKeys(): void {
    this.held.clear();
    this.menuKeys.clear();
    this.mouseMask = 0;
    this.syncDetail();
  }

  /** 창이 뒤로 갔을 때: 누르고 있던 것을 전부 놓는다 */
  releaseAll(): void {
    this.dash.clear();
    this.skill.clear();
    this.interact.clear();
    this.touchMove(0, 0);
    this.touchAim(0, 0, 0, false);
    this.touchDetail = false;
    this.releaseKeys();
  }

  setEnabled(on: boolean): void {
    if (on === this.enabled) return;
    this.enabled = on;
    this.dash.clear();
    this.skill.clear();
    this.interact.clear();
    this.menuKeys.clear();
    this.repeat.reset();
    this.menuArmed = false;
    if (!on) {
      this.mouseButtons(0);
      this.touchMove(0, 0);
      this.touchAim(0, 0, 0, false);
    }
  }

  /** 한 틱 분량의 조작 */
  sample(ctx: AimContext, now: number): InputFrame {
    const frame: InputFrame = {
      mx: 0,
      my: 0,
      aim: this.aim.angle,
      aimDist: this.aim.dist,
      fire: false,
      dash: false,
      skill: false,
      interact: false,
    };
    if (!this.enabled) {
      this.dash.clear();
      this.skill.clear();
      this.interact.clear();
      return frame;
    }

    const keys = this.opts.keys();
    const held = this.held;
    const pad = this.pad;
    const onPad = this.device === 'gamepad' && this.padLive;
    const v = this.v;

    digitalMove(isHeld(keys, 'up', held), isHeld(keys, 'down', held), isHeld(keys, 'left', held), isHeld(keys, 'right', held), v);
    let mx = v.x + this.touchMoveX;
    let my = v.y + this.touchMoveY;
    if (onPad) {
      mx += pad.mx;
      my += pad.my;
    }
    clampLength(mx, my, 1, v);
    frame.mx = v.x;
    frame.my = v.y;

    const src = this.src;
    src.device = this.device;
    src.autoAim = this.opts.autoAim();
    src.cursorKnown = this.cursorKnown;
    src.cursorX = this.cursorX;
    src.cursorY = this.cursorY;
    src.cursorFresh = now - this.cursorMovedAt < MOUSE_AIM_HOLD_MS;
    if (this.device === 'touch') {
      src.stickX = this.touchAimX;
      src.stickY = this.touchAimY;
      src.stickMag = this.touchAimMag;
      src.stickPushed = this.touchAimMag > 0;
    } else {
      src.stickX = onPad ? pad.ax : 0;
      src.stickY = onPad ? pad.ay : 0;
      src.stickMag = onPad ? pad.aimMag : 0;
      src.stickPushed = onPad && pad.aiming;
    }
    src.moveX = frame.mx;
    src.moveY = frame.my;
    resolveAim(this.aim, src, ctx, this.aim);
    frame.aim = this.aim.angle;
    frame.aimDist = this.aim.dist;

    const autoFire = this.opts.autoFire();
    let fire = isHeld(keys, 'fire', held) || this.touchAimHeld;
    // 패드: 방아쇠로 쏜다. 알아서 쏘기가 켜져 있으면 막대를 미는 것만으로도 쏜다
    if (onPad && (pad.fire || (autoFire && pad.aimLen > STICK_FIRE_ON))) fire = true;
    if (autoFire && ctx.hasTarget) fire = true;
    frame.fire = fire;

    frame.dash = this.dash.take();
    frame.skill = this.skill.take();
    frame.interact = this.interact.take();
    return frame;
  }

  private use(device: InputDevice): void {
    if (device !== 'keyboard') this.mouseWake = 0;
    if (device === this.device) return;
    this.device = device;
    this.hooks.onDevice(device);
  }

  private syncDetail(): void {
    const on = isHeld(this.opts.keys(), 'detail', this.held) || (this.padLive && this.pad.detail) || this.touchDetail;
    if (on === this.detail) return;
    this.detail = on;
    this.hooks.onDetail(on);
  }
}
