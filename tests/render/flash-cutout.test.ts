/**
 * 우두머리 · 곁닭은 맞아도 흰 오림(구운 장을 통째로 흰색으로 칠한 것)이 되지 않는다: 우두머리와 같은 옅은 번쩍임(0.3)에
 * 먹선은 그대로, 전조 중에는 번쩍이지 않는다. 보통 닭만 흰 실루엣으로 번쩍인다.
 */
import { describe, expect, it } from 'vitest';
import '@/content';
import { whiteOut } from '@/render/bake';
import { BOSS_FLASH, COMPANION_FLASH, hitFlash, resolveColours } from '@/render/rigs/chicken/rc';
import type { Anim } from '@/render/look';
import { enemyDefOf } from '@/sim/boss';
import { Bosses, Enemies } from '@/sim/registry';

const COMPANIONS = ['twiginjjok', 'beoseunjjok', 'ttari', 'gyeotal', 'ttukkeongjabi', 'munhasaeng'];
const ANIMS: Anim[] = ['idle', 'walk', 'attack', 'hurt', 'stun', 'spawn', 'fly', 'burrow'];

describe('맞은 번쩍임: 흰 오림은 보통 닭만', () => {
  it('곁닭은 우두머리와 같은 옅은 번쩍임', () => {
    expect(COMPANION_FLASH).toBe(BOSS_FLASH);
    expect(BOSS_FLASH).toBeLessThan(0.5);
  });

  it('곁닭 · 우두머리: 어느 동작에서도 구운 장을 흰 오림으로 바꾸지 않고, 먹선을 지킨다. 전조 중에는 번쩍이지 않는다', () => {
    // 우두머리의 생김새는 엔진이 우두머리를 세울 때(enemyDefOf) 우두머리 몸으로 적힌다
    for (const d of Bosses.all()) enemyDefOf(d);
    const looks = [...COMPANIONS.map((id) => [id, Enemies.get(id).look] as const), ...Bosses.all().map((d) => [d.id, d.look] as const)];
    for (const [id, look] of looks) {
      for (const anim of ANIMS) {
        expect(whiteOut(look, anim, true), `${id} ${anim}`).toBe(false);
        const f = hitFlash(look, anim, 1);
        expect(f, `${id} ${anim}`).toBeLessThanOrEqual(BOSS_FLASH + 1e-9);
        expect(resolveColours(look, f).outline, `${id} ${anim}`).toBe(resolveColours(look, 0).outline);
      }
      expect(hitFlash(look, 'windup', 1), id).toBe(0);
      expect(whiteOut(look, 'windup', true), id).toBe(false);
    }
  });

  it('보통 닭은 그대로 흰 실루엣으로 번쩍인다', () => {
    const plain = Enemies.get('hakdong').look;
    expect(plain.aura).toBeUndefined();
    expect(whiteOut(plain, 'idle', true)).toBe(true);
    expect(whiteOut(plain, 'idle', false)).toBe(false);
  });
});
