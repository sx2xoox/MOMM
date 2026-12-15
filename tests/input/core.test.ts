import { describe, expect, it } from 'vitest';
import { MOUSE_AIM_HOLD_MS } from '@/input/aim';
import { InputCore, MOUSE_WAKE_PX } from '@/input/core';
import { MENU_REPEAT_DELAY_MS } from '@/input/edges';
import { PAD_BUTTON } from '@/input/pad';
import type { PadLike } from '@/input/pad';
import type { AimContext, InputDevice, InputFrame, MenuEvent } from '@/input/types';
import { defaultKeys } from '@/meta/defaults';

function rig(first: InputDevice = 'keyboard') {
  const settings = { keys: defaultKeys(), autoAim: false, autoFire: false };
  const log = { devices: [] as InputDevice[], detail: [] as boolean[], menu: [] as Array<[MenuEvent, InputDevice]> };
  const core = new InputCore(
    { keys: () => settings.keys, autoAim: () => settings.autoAim, autoFire: () => settings.autoFire },
    {
      onDevice: (d) => log.devices.push(d),
      onDetail: (h) => log.detail.push(h),
      onMenu: (e, from) => log.menu.push([e, from]),
    },
    first,
  );
  let now = 0;
  const ctx: AimContext = { playerScreenX: 640, playerScreenY: 360, unitsPerPixel: 1, autoAimAngle: null, autoAimDist: 0, hasTarget: false };
  /** 한 틱(1/60초) */
  const tick = (): InputFrame => {
    now += 1000 / 60;
    return core.sample(ctx, now);
  };
  return {
    core,
    settings,
    log,
    ctx,
    tick,
    get now() {
      return now;
    },
    wait(ms: number) {
      now += ms;
    },
  };
}

function pad(opts: { down?: number[]; axes?: number[] } = {}): PadLike {
  const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: opts.down?.includes(i) ?? false, value: opts.down?.includes(i) ? 1 : 0 }));
  return { buttons, axes: opts.axes ?? [0, 0, 0, 0] };
}

describe('키보드로 걷기', () => {
  it('누르고 있는 동안 움직이고, 떼면 선다', () => {
    const r = rig();
    r.core.keyDown('KeyD', false);
    expect(r.tick()).toMatchObject({ mx: 1, my: 0 });
    expect(r.tick()).toMatchObject({ mx: 1, my: 0 });
    r.core.keyUp('KeyD');
    expect(r.tick()).toMatchObject({ mx: 0, my: 0 });
  });

  it('대각선은 길이 1', () => {
    const r = rig();
    r.core.keyDown('KeyW', false);
    r.core.keyDown('ArrowRight', false);
    const f = r.tick();
    expect(Math.hypot(f.mx, f.my)).toBeCloseTo(1, 12);
    expect(f.mx).toBeGreaterThan(0);
    expect(f.my).toBeLessThan(0);
  });

  it('같은 동작의 키 둘 가운데 하나를 떼도 다른 하나가 지킨다', () => {
    const r = rig();
    r.core.keyDown('KeyA', false);
    r.core.keyDown('ArrowLeft', false);
    r.core.keyUp('KeyA');
    expect(r.tick().mx).toBe(-1);
    r.core.keyUp('ArrowLeft');
    expect(r.tick().mx).toBe(0);
  });

  it('배정된 키만 기본 동작을 막는다', () => {
    const r = rig();
    expect(r.core.keyDown('Space', false)).toBe(true);
    expect(r.core.keyDown('Tab', false)).toBe(true);
    expect(r.core.keyDown('F5', false)).toBe(false);
    expect(r.core.keyDown('KeyR', false)).toBe(false);
    expect(r.core.keyUp('Space')).toBe(true);
    expect(r.core.keyUp('F5')).toBe(false);
  });

  it('설정에서 키를 바꾸면 다음 틱부터 따른다', () => {
    const r = rig();
    r.core.keyDown('KeyL', false);
    expect(r.tick().mx).toBe(0);
    r.settings.keys = { ...r.settings.keys, right: ['KeyL'] };
    expect(r.tick().mx).toBe(1);
    r.core.keyUp('KeyL');
    r.core.keyDown('KeyD', false);
    expect(r.tick().mx).toBe(0);
  });
});

describe('한 번만 나가는 누름', () => {
  it('회피는 누른 뒤 첫 틱에 딱 한 번', () => {
    const r = rig();
    r.core.keyDown('Space', false);
    expect(r.tick().dash).toBe(true);
    expect(r.tick().dash).toBe(false);
    // 누르고 있으면 되풀이 누름이 오지만 다시 나가지 않는다
    r.core.keyDown('Space', true);
    r.core.keyDown('Space', true);
    expect(r.tick().dash).toBe(false);
    r.core.keyUp('Space');
    r.core.keyDown('Space', false);
    expect(r.tick().dash).toBe(true);
  });

  it('틱 사이에 눌렀다 뗀 짧은 누름도 놓치지 않는다', () => {
    const r = rig();
    r.core.keyDown('KeyQ', false);
    r.core.keyUp('KeyQ');
    const f = r.tick();
    expect(f.skill).toBe(true);
    expect(r.tick().skill).toBe(false);
  });

  it('틱 사이에 두 번 눌러도 한 번이다', () => {
    const r = rig();
    r.core.keyDown('KeyF', false);
    r.core.keyUp('KeyF');
    r.core.keyDown('KeyF', false);
    expect(r.tick().interact).toBe(true);
    expect(r.tick().interact).toBe(false);
  });

  it('회피·고유 재주·상호작용은 서로 섞이지 않는다', () => {
    const r = rig();
    r.core.keyDown('KeyE', false);
    expect(r.tick()).toMatchObject({ dash: false, skill: true, interact: false });
    r.core.keyDown('ShiftLeft', false);
    r.core.keyDown('KeyF', false);
    expect(r.tick()).toMatchObject({ dash: true, skill: false, interact: true });
  });

  it('마우스 단추에 건 회피도 한 번만', () => {
    const r = rig();
    r.core.mouseButtons(2); // 오른쪽
    expect(r.tick().dash).toBe(true);
    expect(r.tick().dash).toBe(false);
    r.core.mouseButtons(0);
    expect(r.tick().dash).toBe(false);
  });
});

describe('쏘기', () => {
  it('마우스 왼쪽을 누르고 있는 동안', () => {
    const r = rig();
    r.core.mouseButtons(1);
    expect(r.tick().fire).toBe(true);
    expect(r.tick().fire).toBe(true);
    r.core.mouseButtons(0);
    expect(r.tick().fire).toBe(false);
  });

  it('누른 채 다른 단추를 더 눌렀다 떼도 쏘기는 이어진다', () => {
    const r = rig();
    r.core.mouseButtons(1);
    r.core.mouseButtons(1 | 2);
    expect(r.tick()).toMatchObject({ fire: true, dash: true });
    r.core.mouseButtons(1);
    expect(r.tick()).toMatchObject({ fire: true, dash: false });
  });

  it('알아서 쏘기: 표적이 있을 때만 저절로 쏜다', () => {
    const r = rig();
    r.settings.autoFire = true;
    expect(r.tick().fire).toBe(false);
    r.ctx.hasTarget = true;
    r.ctx.autoAimAngle = 1;
    r.ctx.autoAimDist = 300;
    expect(r.tick().fire).toBe(true);
    r.settings.autoFire = false;
    expect(r.tick().fire).toBe(false);
  });

  it('알아서 쏘기가 켜져 있어도 손으로 쏠 수 있다', () => {
    const r = rig();
    r.settings.autoFire = true;
    r.core.keyDown('KeyJ', false);
    expect(r.tick().fire).toBe(true);
  });
});

describe('마우스로 겨누기', () => {
  it('밤손님의 화면 자리에서 커서 쪽', () => {
    const r = rig();
    r.core.mouseMove(640, 100, r.now);
    const f = r.tick();
    expect(f.aim).toBeCloseTo(-Math.PI / 2, 12);
    expect(f.aimDist).toBeCloseTo(260, 9);
    r.ctx.unitsPerPixel = 2;
    expect(r.tick().aimDist).toBeCloseTo(520, 9);
  });

  it('밤손님이 화면에서 움직이면 커서가 가만있어도 각도가 바뀐다', () => {
    const r = rig();
    r.core.mouseMove(900, 360, r.now);
    expect(r.tick().aim).toBeCloseTo(0, 12);
    r.ctx.playerScreenX = 900;
    r.ctx.playerScreenY = 660;
    expect(r.tick().aim).toBeCloseTo(-Math.PI / 2, 12);
  });

  it('알아서 겨누기: 마우스를 움직이는 동안과 그 뒤 잠깐은 커서, 그다음은 표적', () => {
    const r = rig();
    r.settings.autoAim = true;
    r.ctx.hasTarget = true;
    r.ctx.autoAimAngle = 2;
    r.ctx.autoAimDist = 345;
    r.core.mouseMove(100, 360, r.now);
    r.core.mouseMove(140, 360, r.now);
    expect(r.tick().aim).toBeCloseTo(Math.PI, 12);
    r.wait(MOUSE_AIM_HOLD_MS - 100);
    expect(r.tick().aim).toBeCloseTo(Math.PI, 12);
    r.wait(200);
    expect(r.tick()).toMatchObject({ aim: 2, aimDist: 345 });
    // 다시 움직이면 커서가 이긴다
    r.core.mouseMove(640, 660, r.now);
    expect(r.tick().aim).toBeCloseTo(Math.PI / 2, 12);
  });

  it('커서가 제자리에서 떨기만 하면 움직인 것으로 치지 않는다', () => {
    const r = rig();
    r.settings.autoAim = true;
    r.ctx.hasTarget = true;
    r.ctx.autoAimAngle = 2;
    r.core.mouseMove(100, 360, r.now);
    r.wait(MOUSE_AIM_HOLD_MS + 50);
    r.core.mouseMove(100.2, 360.1, r.now);
    expect(r.tick().aim).toBe(2);
  });
});

describe('창이 뒤로 갔을 때', () => {
  it('누르고 있던 것이 전부 풀린다 (키가 박히지 않는다)', () => {
    const r = rig();
    r.core.keyDown('KeyW', false);
    r.core.keyDown('Tab', false);
    r.core.mouseButtons(1);
    r.core.keyDown('Space', false);
    expect(r.log.detail).toEqual([true]);
    r.core.releaseAll();
    const f = r.tick();
    expect(f).toMatchObject({ mx: 0, my: 0, fire: false, dash: false });
    expect(r.log.detail).toEqual([true, false]);
    // 떼는 신호가 뒤늦게 와도 탈이 없다
    r.core.keyUp('KeyW');
    r.core.mouseButtons(0);
    expect(r.tick()).toMatchObject({ mx: 0, fire: false });
  });

  it('돌아와서 여전히 누르고 있는 키는 되풀이 누름으로 다시 잡힌다', () => {
    const r = rig();
    r.core.keyDown('KeyD', false);
    r.core.releaseAll();
    expect(r.tick().mx).toBe(0);
    r.core.keyDown('KeyD', true);
    expect(r.tick().mx).toBe(1);
  });

  it('되풀이 누름은 회피를 다시 내지 않는다', () => {
    const r = rig();
    r.core.keyDown('Space', false);
    r.tick();
    r.core.releaseAll();
    r.core.keyDown('Space', true);
    expect(r.tick().dash).toBe(false);
  });
});

describe('메뉴가 열려 있을 때 (setEnabled(false))', () => {
  it('싸움 조작이 꺼진다. 조준은 마지막 값을 지킨다', () => {
    const r = rig();
    r.core.mouseMove(640, 660, r.now);
    r.core.keyDown('KeyD', false);
    r.core.mouseButtons(1);
    const before = r.tick();
    expect(before).toMatchObject({ mx: 1, fire: true });
    r.core.setEnabled(false);
    r.core.keyDown('KeyF', false);
    const f = r.tick();
    expect(f).toMatchObject({ mx: 0, my: 0, fire: false, dash: false, skill: false, interact: false });
    expect(f.aim).toBe(before.aim);
    expect(f.aimDist).toBe(before.aimDist);
  });

  it('메뉴에서 누른 키가 싸움으로 넘어가 회피가 되지 않는다', () => {
    const r = rig();
    r.core.setEnabled(false);
    r.core.keyDown('Space', false);
    r.core.setEnabled(true);
    r.core.keyDown('Space', true);
    expect(r.tick().dash).toBe(false);
    r.core.keyUp('Space');
    r.core.keyDown('Space', false);
    expect(r.tick().dash).toBe(true);
  });

  it('싸움에서 걸린 회피는 메뉴가 닫힌 뒤에 나가지 않는다', () => {
    const r = rig();
    r.core.keyDown('Space', false);
    r.core.setEnabled(false);
    r.core.setEnabled(true);
    expect(r.tick().dash).toBe(false);
  });

  it('메뉴 내내 누르고 있던 이동 키는 닫히면 바로 걷는다', () => {
    const r = rig();
    r.core.keyDown('KeyA', false);
    r.core.setEnabled(false);
    expect(r.tick().mx).toBe(0);
    r.core.setEnabled(true);
    expect(r.tick().mx).toBe(-1);
  });

  it('마우스 누름은 받지 않고, 닫힌 뒤에도 새로 눌러야 쏜다', () => {
    const r = rig();
    r.core.mouseButtons(1);
    r.core.setEnabled(false);
    expect(r.core.mouseDown).toBe(false);
    r.core.mouseButtons(1);
    r.core.setEnabled(true);
    expect(r.tick().fire).toBe(false);
    r.core.mouseButtons(1);
    expect(r.tick().fire).toBe(true);
  });

  it('키보드: 화살표 아닌 이동 키와 Esc 아닌 멈춤 키만 메뉴 신호가 된다', () => {
    const r = rig();
    r.core.setEnabled(false);
    expect(r.core.keyDown('KeyW', false)).toBe(true);
    expect(r.core.keyDown('KeyD', false)).toBe(true);
    expect(r.core.keyDown('KeyP', false)).toBe(true);
    // 화면이 스스로 받는 키: 건드리지 않고, 기본 동작도 막지 않는다
    for (const code of ['ArrowUp', 'ArrowLeft', 'Enter', 'Space', 'Escape', 'Tab']) expect(r.core.keyDown(code, false)).toBe(false);
    // 메뉴와 상관없는 싸움 키
    expect(r.core.keyDown('KeyQ', false)).toBe(false);
    expect(r.log.menu).toEqual([
      ['up', 'keyboard'],
      ['right', 'keyboard'],
      ['pause', 'keyboard'],
    ]);
  });

  it('키보드: 누르고 있으면 방향이 되풀이되지만, 메뉴가 열리기 전부터 누르던 키는 아니다', () => {
    const r = rig();
    r.core.keyDown('KeyS', false);
    r.core.setEnabled(false);
    r.core.keyDown('KeyS', true);
    r.core.keyDown('KeyS', true);
    expect(r.log.menu).toEqual([]);
    r.core.keyUp('KeyS');
    r.core.keyDown('KeyS', false);
    r.core.keyDown('KeyS', true);
    expect(r.log.menu).toEqual([
      ['down', 'keyboard'],
      ['down', 'keyboard'],
    ]);
    // 멈춤은 되풀이하지 않는다
    r.core.keyDown('KeyP', false);
    r.core.keyDown('KeyP', true);
    expect(r.log.menu.filter(([e]) => e === 'pause')).toHaveLength(1);
  });

  it('싸움 중에는 멈춤 키만 메뉴 신호를 낸다 (Esc 포함)', () => {
    const r = rig();
    r.core.keyDown('KeyW', false);
    r.core.keyDown('Escape', false);
    r.core.keyDown('Escape', true);
    r.core.keyUp('Escape');
    r.core.keyDown('KeyP', false);
    expect(r.log.menu).toEqual([
      ['pause', 'keyboard'],
      ['pause', 'keyboard'],
    ]);
  });
});

describe('패드', () => {
  it('왼쪽 막대로 걷고, 방아쇠로 쏘고, 단추는 한 번씩만', () => {
    const r = rig();
    r.core.padUpdate(pad({ axes: [0, -1, 0, 0], down: [PAD_BUTTON.RT, PAD_BUTTON.RB] }), r.now);
    expect(r.core.device).toBe('gamepad');
    const f = r.tick();
    expect(f.my).toBeCloseTo(-1, 12);
    expect(f).toMatchObject({ fire: true, skill: true, dash: false });
    r.core.padUpdate(pad({ axes: [0, -1, 0, 0], down: [PAD_BUTTON.RT, PAD_BUTTON.RB] }), r.now);
    expect(r.tick()).toMatchObject({ fire: true, skill: false });
    r.core.padUpdate(pad({ down: [PAD_BUTTON.LT, PAD_BUTTON.X] }), r.now);
    expect(r.tick()).toMatchObject({ fire: false, dash: true, interact: true, my: 0 });
  });

  it('한 프레임에 두 번 읽어도 누름은 한 번이다', () => {
    const r = rig();
    const p = pad({ down: [PAD_BUTTON.A] });
    r.core.padUpdate(p, r.now);
    r.core.padUpdate(p, r.now);
    expect(r.tick().dash).toBe(true);
    r.core.padUpdate(p, r.now);
    expect(r.tick().dash).toBe(false);
  });

  it('오른쪽 막대로 겨누고, 놓으면 마지막 각도를 지킨다', () => {
    const r = rig();
    r.core.padUpdate(pad({ axes: [0, 0, 0, 1] }), r.now);
    expect(r.tick().aim).toBeCloseTo(Math.PI / 2, 12);
    r.core.padUpdate(pad({ axes: [0, 0, 0.05, 0.1] }), r.now);
    const f = r.tick();
    expect(f.aim).toBeCloseTo(Math.PI / 2, 12);
    expect(f.fire).toBe(false);
  });

  it('오른쪽 막대를 미는 것만으로 쏘는 것은 알아서 쏘기가 켜져 있을 때다', () => {
    const r = rig();
    r.core.padUpdate(pad({ axes: [0, 0, 0.9, 0] }), r.now);
    expect(r.tick().fire).toBe(false);
    r.settings.autoFire = true;
    expect(r.tick().fire).toBe(true);
    r.core.padUpdate(pad({ axes: [0, 0, 0.4, 0] }), r.now);
    expect(r.tick().fire).toBe(false);
  });

  it('Y 를 누르고 있는 동안 "더 보기"', () => {
    const r = rig();
    r.core.padUpdate(pad({ down: [PAD_BUTTON.Y] }), r.now);
    r.core.padUpdate(pad({ down: [PAD_BUTTON.Y] }), r.now);
    r.core.padUpdate(pad(), r.now);
    expect(r.log.detail).toEqual([true, false]);
  });

  it('Start 는 싸움 중에도 메뉴 중에도 멈춤 신호 한 번', () => {
    const r = rig();
    r.core.padUpdate(pad({ down: [PAD_BUTTON.START] }), r.now);
    r.core.padUpdate(pad({ down: [PAD_BUTTON.START] }), r.now);
    r.core.padUpdate(pad(), r.now);
    r.core.setEnabled(false);
    r.core.padUpdate(pad({ down: [PAD_BUTTON.START] }), r.now);
    expect(r.log.menu).toEqual([
      ['pause', 'gamepad'],
      ['pause', 'gamepad'],
    ]);
  });

  it('메뉴: A 확인, B 뒤로, 방향은 누르고 있으면 되풀이', () => {
    const r = rig();
    r.core.setEnabled(false);
    r.core.padUpdate(pad(), 0);
    r.core.padUpdate(pad({ down: [PAD_BUTTON.A] }), 10);
    r.core.padUpdate(pad({ down: [PAD_BUTTON.A] }), 20);
    r.core.padUpdate(pad({ down: [PAD_BUTTON.B] }), 30);
    r.core.padUpdate(pad({ down: [PAD_BUTTON.DOWN] }), 40);
    r.core.padUpdate(pad({ down: [PAD_BUTTON.DOWN] }), 40 + MENU_REPEAT_DELAY_MS - 1);
    r.core.padUpdate(pad({ down: [PAD_BUTTON.DOWN] }), 40 + MENU_REPEAT_DELAY_MS);
    r.core.padUpdate(pad({ axes: [-1, 0, 0, 0] }), 900);
    expect(r.log.menu).toEqual([
      ['ok', 'gamepad'],
      ['back', 'gamepad'],
      ['down', 'gamepad'],
      ['down', 'gamepad'],
      ['left', 'gamepad'],
    ]);
    // 메뉴에서는 싸움 조작이 나가지 않는다
    expect(r.tick()).toMatchObject({ dash: false, mx: 0, my: 0 });
  });

  it('메뉴에서 누른 A 가 싸움으로 넘어가 회피가 되지 않고, 싸움에서 누른 A 가 메뉴의 확인이 되지 않는다', () => {
    const r = rig();
    r.core.padUpdate(pad({ down: [PAD_BUTTON.A] }), r.now);
    expect(r.tick().dash).toBe(true);
    r.core.setEnabled(false);
    r.core.padUpdate(pad({ down: [PAD_BUTTON.A] }), r.now);
    expect(r.log.menu).toEqual([]);
    r.core.padUpdate(pad(), r.now);
    r.core.padUpdate(pad({ down: [PAD_BUTTON.A] }), r.now);
    expect(r.log.menu).toEqual([['ok', 'gamepad']]);
    r.core.setEnabled(true);
    r.core.padUpdate(pad({ down: [PAD_BUTTON.A] }), r.now);
    expect(r.tick().dash).toBe(false);
  });

  it('메뉴가 열릴 때 밀고 있던 막대는 한 번 놓아야 방향이 된다', () => {
    const r = rig();
    r.core.padUpdate(pad({ axes: [0, -1, 0, 0] }), 0);
    r.core.setEnabled(false);
    r.core.padUpdate(pad({ axes: [0, -1, 0, 0] }), 16);
    r.core.padUpdate(pad({ axes: [0, -1, 0, 0] }), 600);
    expect(r.log.menu).toEqual([]);
    r.core.padUpdate(pad(), 616);
    r.core.padUpdate(pad({ axes: [0, -1, 0, 0] }), 632);
    expect(r.log.menu).toEqual([['up', 'gamepad']]);
  });

  it('패드를 뽑으면 누르고 있던 것이 풀린다', () => {
    const r = rig();
    r.core.padUpdate(pad({ axes: [1, 0, 0, 0], down: [PAD_BUTTON.RT, PAD_BUTTON.Y] }), r.now);
    expect(r.tick()).toMatchObject({ mx: 1, fire: true });
    r.core.padUpdate(null, r.now);
    expect(r.tick()).toMatchObject({ mx: 0, fire: false });
    expect(r.log.detail).toEqual([true, false]);
  });

  it('키보드로 놀 때는 책상 위 패드의 쏠린 막대가 끼어들지 않는다', () => {
    const r = rig();
    r.core.padUpdate(pad({ axes: [0.3, 0, 0, 0] }), r.now);
    expect(r.core.device).toBe('keyboard');
    expect(r.tick().mx).toBe(0);
    r.core.keyDown('KeyA', false);
    expect(r.tick().mx).toBe(-1);
  });
});

describe('터치', () => {
  it('왼쪽 막대로 걷고, 오른쪽 막대에 손이 닿아 있는 동안 쏜다', () => {
    const r = rig('touch');
    r.core.touchBegan();
    r.core.touchMove(0.6, -0.8);
    r.core.touchAim(0, 0, 0, true);
    const f = r.tick();
    expect(f).toMatchObject({ mx: 0.6, my: -0.8, fire: true });
    r.core.touchAim(0, 0, 0, false);
    expect(r.tick().fire).toBe(false);
  });

  it('오른쪽 막대를 밀면 그쪽, 밀지 않았고 표적이 있으면 표적 쪽 (설정과 상관없이)', () => {
    const r = rig('touch');
    r.ctx.hasTarget = true;
    r.ctx.autoAimAngle = 2.5;
    r.ctx.autoAimDist = 280;
    r.core.touchAim(0, 0, 0, true);
    expect(r.tick()).toMatchObject({ aim: 2.5, aimDist: 280, fire: true });
    r.core.touchAim(0, -1, 1, true);
    expect(r.tick().aim).toBeCloseTo(-Math.PI / 2, 12);
    r.core.touchAim(0, 0, 0, false);
    expect(r.tick().aim).toBe(2.5);
  });

  it('겨눌 데가 없으면 걷는 쪽을 본다', () => {
    const r = rig('touch');
    r.core.touchMove(-1, 0);
    expect(r.tick().aim).toBeCloseTo(Math.PI, 12);
  });

  it('화면 단추는 한 번씩만, 멈춤 단추는 메뉴 신호', () => {
    const r = rig('touch');
    r.core.press('dash', 'touch');
    r.core.press('skill', 'touch');
    expect(r.tick()).toMatchObject({ dash: true, skill: true, interact: false });
    expect(r.tick()).toMatchObject({ dash: false, skill: false });
    r.core.pause('touch');
    expect(r.log.menu).toEqual([['pause', 'touch']]);
  });

  it('메뉴가 열리면 막대가 놓인다', () => {
    const r = rig('touch');
    r.core.touchMove(1, 0);
    r.core.touchAim(1, 0, 1, true);
    r.core.setEnabled(false);
    r.core.setEnabled(true);
    expect(r.tick()).toMatchObject({ mx: 0, fire: false });
  });

  it('메뉴에서 길게 누르면 "더 보기"', () => {
    const r = rig('touch');
    r.core.setTouchDetail(true);
    r.core.setTouchDetail(true);
    r.core.setTouchDetail(false);
    expect(r.log.detail).toEqual([true, false]);
  });
});

describe('마지막으로 쓴 장치', () => {
  it('쓴 장치로 바뀌고, 같은 장치면 다시 알리지 않는다', () => {
    const r = rig();
    r.core.keyDown('KeyW', false);
    expect(r.log.devices).toEqual([]);
    r.core.padUpdate(pad({ down: [PAD_BUTTON.A] }), r.now);
    r.core.padUpdate(pad({ down: [PAD_BUTTON.A] }), r.now);
    r.core.touchBegan();
    r.core.keyDown('KeyD', false);
    expect(r.log.devices).toEqual(['gamepad', 'touch', 'keyboard']);
  });

  it('패드를 쓰다가 마우스가 살짝 밀린 것으로는 바뀌지 않는다', () => {
    const r = rig();
    r.core.mouseMove(100, 100, r.now);
    r.core.padUpdate(pad({ down: [PAD_BUTTON.A] }), r.now);
    r.core.mouseMove(100 + MOUSE_WAKE_PX / 2, 100, r.now);
    expect(r.core.device).toBe('gamepad');
    r.core.mouseMove(100 + MOUSE_WAKE_PX * 2, 100, r.now);
    expect(r.core.device).toBe('keyboard');
  });

  it('마우스 단추를 누르면 바로 바뀐다', () => {
    const r = rig('touch');
    r.core.mouseButtons(1);
    expect(r.core.device).toBe('keyboard');
  });

  it('패드에서 키보드로 넘어오면 패드 막대는 더 듣지 않는다', () => {
    const r = rig();
    r.core.padUpdate(pad({ axes: [1, 0, 0, 0] }), r.now);
    expect(r.tick().mx).toBe(1);
    r.core.keyDown('KeyW', false);
    r.core.padUpdate(pad({ axes: [0.3, 0, 0, 0] }), r.now);
    const f = r.tick();
    expect(f.mx).toBe(0);
    expect(f.my).toBe(-1);
  });
});

describe('"더 보기" 키', () => {
  it('누르고 있는 동안만 켜진다', () => {
    const r = rig();
    r.core.keyDown('Tab', false);
    r.core.keyDown('Tab', true);
    r.core.keyUp('Tab');
    expect(r.log.detail).toEqual([true, false]);
  });

  it('메뉴에서도 신호는 따라간다 (기본 동작은 화면이 막는다)', () => {
    const r = rig();
    r.core.setEnabled(false);
    expect(r.core.keyDown('Tab', false)).toBe(false);
    expect(r.log.detail).toEqual([true]);
    r.core.keyUp('Tab');
    expect(r.log.detail).toEqual([true, false]);
  });
});
