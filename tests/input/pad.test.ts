import { describe, expect, it } from 'vitest';
import { STICK_DEAD } from '@/input/maths';
import { MENU_STICK_OFF, MENU_STICK_ON, PAD_BUTTON, PAD_LABEL, PAD_MAP, emptyPadState, menuDirOf, pickPad, readPad } from '@/input/pad';
import type { PadLike } from '@/input/pad';

/** 흉내 낸 패드. down 에 적은 단추만 눌려 있다 */
function pad(opts: { down?: number[]; values?: Record<number, number>; axes?: number[]; buttons?: number } = {}): PadLike & { connected: boolean } {
  const count = opts.buttons ?? 17;
  const buttons = Array.from({ length: count }, (_, i) => {
    const value = opts.values?.[i] ?? (opts.down?.includes(i) ? 1 : 0);
    return { pressed: opts.down?.includes(i) ?? false, value };
  });
  return { buttons, axes: opts.axes ?? [0, 0, 0, 0], connected: true };
}

const st = emptyPadState();

describe('패드 읽기', () => {
  it('가만둔 패드는 아무것도 아니다', () => {
    readPad(pad(), st);
    expect(st).toEqual(emptyPadState());
  });

  it('기본 배치: RT 쏘기 · LT/A 회피 · RB 고유 재주 · X 상호작용 · Y 더 보기 · Start 멈춤', () => {
    expect(readPad(pad({ down: [PAD_BUTTON.RT] }), st).fire).toBe(true);
    expect(readPad(pad({ down: [PAD_BUTTON.LT] }), st).dash).toBe(true);
    expect(readPad(pad({ down: [PAD_BUTTON.A] }), st).dash).toBe(true);
    expect(readPad(pad({ down: [PAD_BUTTON.RB] }), st).skill).toBe(true);
    expect(readPad(pad({ down: [PAD_BUTTON.X] }), st).interact).toBe(true);
    expect(readPad(pad({ down: [PAD_BUTTON.Y] }), st).detail).toBe(true);
    expect(readPad(pad({ down: [PAD_BUTTON.START] }), st).pause).toBe(true);
    // 메뉴에서: A 확인, B 뒤로
    expect(readPad(pad({ down: [PAD_BUTTON.A] }), st).ok).toBe(true);
    expect(readPad(pad({ down: [PAD_BUTTON.B] }), st).back).toBe(true);
    // 서로 섞이지 않는다
    readPad(pad({ down: [PAD_BUTTON.RB] }), st);
    expect([st.fire, st.dash, st.interact, st.detail, st.pause, st.ok, st.back]).toEqual([false, false, false, false, false, false, false]);
  });

  it('방아쇠는 반쯤 당겨도 눌린 것이다 (pressed 를 안 주는 패드)', () => {
    expect(readPad(pad({ values: { [PAD_BUTTON.RT]: 0.6 } }), st).fire).toBe(true);
    expect(readPad(pad({ values: { [PAD_BUTTON.RT]: 0.1 } }), st).fire).toBe(false);
    expect(readPad(pad({ values: { [PAD_BUTTON.LT]: 0.45 } }), st).dash).toBe(true);
  });

  it('왼쪽 막대: 사각지대 0.18 을 지나 다시 편 값', () => {
    readPad(pad({ axes: [0.1, 0.1, 0, 0] }), st);
    expect([st.mx, st.my]).toEqual([0, 0]);
    readPad(pad({ axes: [0.59, 0, 0, 0] }), st);
    expect(st.mx).toBeCloseTo((0.59 - STICK_DEAD) / (1 - STICK_DEAD), 12);
    readPad(pad({ axes: [0, -1, 0, 0] }), st);
    expect(st.my).toBeCloseTo(-1, 12);
    readPad(pad({ axes: [1, 1, 0, 0] }), st);
    expect(Math.hypot(st.mx, st.my)).toBeCloseTo(1, 12);
  });

  it('막대가 가만있으면 십자키로 걷는다 (대각선은 길이 1)', () => {
    readPad(pad({ down: [PAD_BUTTON.LEFT] }), st);
    expect([st.mx, st.my]).toEqual([-1, 0]);
    readPad(pad({ down: [PAD_BUTTON.UP, PAD_BUTTON.RIGHT] }), st);
    expect(Math.hypot(st.mx, st.my)).toBeCloseTo(1, 12);
    expect(st.my).toBeLessThan(0);
  });

  it('오른쪽 막대: 조금 밀면 아직 겨누는 게 아니다', () => {
    readPad(pad({ axes: [0, 0, 0.2, 0.1] }), st);
    expect(st.aiming).toBe(false);
    expect(st.aimMag).toBe(0);
    readPad(pad({ axes: [0, 0, 0, -0.9] }), st);
    expect(st.aiming).toBe(true);
    expect(Math.atan2(st.ay, st.ax)).toBeCloseTo(-Math.PI / 2, 12);
    expect(st.aimLen).toBeCloseTo(0.9, 12);
    expect(st.aimMag).toBeGreaterThan(0.8);
  });

  it('단추와 축이 모자란 패드도 견딘다', () => {
    const small: PadLike = { buttons: [{ pressed: true, value: 1 }, undefined, null], axes: [0.9] };
    readPad(small, st);
    expect(st.dash).toBe(true);
    expect(st.fire).toBe(false);
    expect(st.pause).toBe(false);
    expect(st.mx).toBeGreaterThan(0.8);
    expect(st.my).toBe(0);
    expect(st.aiming).toBe(false);
    expect(readPad({ buttons: [], axes: [] }, st)).toEqual(emptyPadState());
    expect(readPad({ buttons: [], axes: [Number.NaN, null, undefined, 0.2] }, st).active).toBe(false);
  });

  it('살짝 쏠린 낡은 막대는 "패드를 잡았다"가 아니다', () => {
    expect(readPad(pad({ axes: [0.3, 0.1, 0, 0] }), st).active).toBe(false);
    expect(st.mx).toBeGreaterThan(0);
    expect(readPad(pad({ axes: [0.7, 0, 0, 0] }), st).active).toBe(true);
    expect(readPad(pad({ axes: [0, 0, 0.3, 0.3] }), st).active).toBe(false);
    expect(readPad(pad({ axes: [0, 0, 0.6, 0] }), st).active).toBe(true);
    expect(readPad(pad({ down: [PAD_BUTTON.L3] }), st).active).toBe(true);
  });
});

describe('안내에 적는 단추 이름', () => {
  it('동작마다 이름이 있고, 그 이름의 단추가 실제로 그 동작에 걸려 있다', () => {
    const names: Record<string, number> = { A: PAD_BUTTON.A, B: PAD_BUTTON.B, X: PAD_BUTTON.X, Y: PAD_BUTTON.Y, LT: PAD_BUTTON.LT, RT: PAD_BUTTON.RT, RB: PAD_BUTTON.RB, Start: PAD_BUTTON.START };
    for (const action of Object.keys(PAD_MAP) as Array<keyof typeof PAD_MAP>) {
      const label = PAD_LABEL[action];
      expect(names[label], `${action} → ${label}`).toBeDefined();
      expect((PAD_MAP[action] as readonly number[]).includes(names[label]!)).toBe(true);
    }
  });
});

describe('메뉴 방향', () => {
  it('십자키가 먼저다', () => {
    expect(menuDirOf(pad({ down: [PAD_BUTTON.UP], axes: [1, 0, 0, 0] }), null)).toBe('up');
    expect(menuDirOf(pad({ down: [PAD_BUTTON.RIGHT] }), null)).toBe('right');
  });

  it('막대는 크게 밀어야 들어가고, 충분히 돌아와야 풀린다', () => {
    expect(menuDirOf(pad({ axes: [0, MENU_STICK_ON - 0.05, 0, 0] }), null)).toBeNull();
    expect(menuDirOf(pad({ axes: [0, MENU_STICK_ON + 0.05, 0, 0] }), null)).toBe('down');
    // 잡고 있는 동안에는 문턱이 낮다
    expect(menuDirOf(pad({ axes: [0, MENU_STICK_OFF + 0.05, 0, 0] }), 'down')).toBe('down');
    expect(menuDirOf(pad({ axes: [0, MENU_STICK_OFF - 0.05, 0, 0] }), 'down')).toBeNull();
  });

  it('더 많이 민 축을 따른다', () => {
    expect(menuDirOf(pad({ axes: [-0.9, 0.3, 0, 0] }), null)).toBe('left');
    expect(menuDirOf(pad({ axes: [0.3, -0.9, 0, 0] }), null)).toBe('up');
  });

  it('대각선 근처에서 오락가락하지 않는다', () => {
    // 아래를 잡고 있다가 옆이 조금 더 커져도 아래를 지킨다
    expect(menuDirOf(pad({ axes: [0.75, 0.7, 0, 0] }), 'down')).toBe('down');
    expect(menuDirOf(pad({ axes: [0.75, 0.7, 0, 0] }), 'right')).toBe('right');
    // 확실히 넘어가면 바뀐다
    expect(menuDirOf(pad({ axes: [0.95, 0.5, 0, 0] }), 'down')).toBe('right');
  });

  it('readPad 가 지난 방향을 받아 같은 규칙을 쓴다', () => {
    expect(readPad(pad({ axes: [0, 0.5, 0, 0] }), st, null).menuDir).toBeNull();
    expect(readPad(pad({ axes: [0, 0.5, 0, 0] }), st, 'down').menuDir).toBe('down');
  });
});

describe('패드 고르기', () => {
  const scratch = emptyPadState();

  it('패드가 없으면 null', () => {
    expect(pickPad([], -1, scratch)).toBeNull();
    expect(pickPad([null, undefined], 0, scratch)).toBeNull();
  });

  it('하나뿐이면 그것', () => {
    const a = pad();
    expect(pickPad([null, a], -1, scratch)).toEqual({ pad: a, index: 1 });
  });

  it('만지고 있는 패드로 옮겨 간다', () => {
    const a = pad();
    const b = pad({ down: [PAD_BUTTON.A] });
    expect(pickPad([a, b], 0, scratch)?.index).toBe(1);
  });

  it('둘 다 가만있으면 쓰던 것을 지킨다', () => {
    expect(pickPad([pad(), pad()], 1, scratch)?.index).toBe(1);
  });

  it('쓰던 패드를 만지고 있으면 다른 패드가 끼어들지 못한다', () => {
    const a = pad({ down: [PAD_BUTTON.B] });
    const b = pad({ down: [PAD_BUTTON.A] });
    expect(pickPad([a, b], 1, scratch)?.index).toBe(1);
    expect(pickPad([a, b], 0, scratch)?.index).toBe(0);
  });

  it('빠진 패드는 건너뛴다', () => {
    const gone = { ...pad({ down: [PAD_BUTTON.A] }), connected: false };
    const b = pad();
    expect(pickPad([gone, b], 0, scratch)).toEqual({ pad: b, index: 1 });
  });
});
