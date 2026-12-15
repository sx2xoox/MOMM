import { describe, expect, it } from 'vitest';
import * as input from '@/input';
import { EMPTY_INPUT } from '@/input/types';

describe('입력 묶음이 내놓는 것', () => {
  it('브라우저가 없는 곳(Node)에서도 읽힌다', () => {
    expect(typeof input.createInput).toBe('function');
    expect(input.EMPTY_INPUT).toBe(EMPTY_INPUT);
    expect(input.PAD_BUTTON.A).toBe(0);
    expect(input.PAD_MAP.fire).toEqual([input.PAD_BUTTON.RT]);
    expect(input.PAD_LABEL.dash).toBe('LT');
  });

  it('빈 조작은 얼어 있다 (시뮬레이션이 실수로 고치지 못한다)', () => {
    expect(Object.isFrozen(EMPTY_INPUT)).toBe(true);
    expect(EMPTY_INPUT).toEqual({ mx: 0, my: 0, aim: 0, aimDist: 200, fire: false, dash: false, skill: false, interact: false });
  });
});
