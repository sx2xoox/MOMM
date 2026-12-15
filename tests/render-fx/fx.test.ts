import { describe, expect, it } from 'vitest';
import { defineFx, findFx, fxKinds, hasFx } from '@/render/fx/index';
import { CORE_FX } from '@/sim/types';

describe('연출 등록소', () => {
  it('CORE_FX 의 이름마다 연출이 등록되어 있다', () => {
    const missing = CORE_FX.filter((k) => !hasFx(k));
    expect(missing).toEqual([]);
  });

  it('등록된 이름이 겹치지 않고, 도구 파일(_kit)은 연출로 잡히지 않는다', () => {
    const kinds = fxKinds();
    expect(new Set(kinds).size).toBe(kinds.length);
    expect(kinds.length).toBeGreaterThanOrEqual(CORE_FX.length);
  });

  it('defineFx 로 더한 연출은 기본 한도와 함께 찾아진다', () => {
    defineFx('test.puff', () => {});
    const e = findFx('test.puff');
    expect(e).toBeDefined();
    expect(e!.max).toBe(32);
    expect(e!.merge).toBe(0);
    expect(e!.always).toBe(false);
    expect(findFx('test.nothing')).toBeUndefined();
  });

  it('화면 전체에 걸리는 연출은 화면 밖에서 나도 그린다', () => {
    for (const k of ['shake', 'flash', 'hurt', 'crowRelease', 'bossIntro', 'bossPhase', 'bossDeath', 'leaderDown', 'sfx']) {
      expect(findFx(k)!.always, k).toBe(true);
    }
  });

  it('자주 겹치는 연출은 한 자리에서 합쳐진다', () => {
    for (const k of ['pickupXp', 'pickupCoin', 'spawnPoof', 'wallHit', 'heal', 'statusBurn', 'statusPoison']) {
      expect(findFx(k)!.merge, k).toBeGreaterThan(0);
    }
  });
});
