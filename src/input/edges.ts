/**
 * 눌림을 "한 번"으로 바꾸는 것들. 시간은 밖에서 받는다(ms).
 */
import type { MenuDir } from './types';

/**
 * 걸쇠: 누른 순간 걸리고, 다음 틱이 가져가면 풀린다.
 * 틱 사이에 눌렀다 뗀 짧은 누름도 놓치지 않고, 오래 눌러도 한 번만 나간다.
 */
export class Latch {
  private on = false;

  set(): void {
    this.on = true;
  }

  /** 걸려 있었으면 true 를 돌려주고 푼다 */
  take(): boolean {
    const was = this.on;
    this.on = false;
    return was;
  }

  clear(): void {
    this.on = false;
  }
}

/** 누르고 있는 상태(패드 단추처럼 물어서 읽는 것)에서 "막 눌렀다"를 뽑는다 */
export class Press {
  private was = false;

  /** 이번에 처음 눌렸으면 true */
  update(down: boolean): boolean {
    const rose = down && !this.was;
    this.was = down;
    return rose;
  }

  get held(): boolean {
    return this.was;
  }

  reset(): void {
    this.was = false;
  }
}

/** 방향을 누르고 있을 때: 처음 한 번, 잠깐 쉬고, 그 뒤로는 일정하게 되풀이한다 */
export const MENU_REPEAT_DELAY_MS = 380;
export const MENU_REPEAT_EVERY_MS = 130;

export class MenuRepeat {
  private dir: MenuDir | null = null;
  private nextAt = 0;

  /** 지금 누르고 있는 방향을 넣는다. 이번에 내보낼 방향이 있으면 돌려준다 */
  update(dir: MenuDir | null, now: number): MenuDir | null {
    if (dir === null) {
      this.dir = null;
      return null;
    }
    if (dir !== this.dir) {
      this.dir = dir;
      this.nextAt = now + MENU_REPEAT_DELAY_MS;
      return dir;
    }
    if (now >= this.nextAt) {
      // 프레임이 밀렸어도 한꺼번에 여러 번 내보내지 않는다
      this.nextAt = now + MENU_REPEAT_EVERY_MS;
      return dir;
    }
    return null;
  }

  reset(): void {
    this.dir = null;
    this.nextAt = 0;
  }
}
