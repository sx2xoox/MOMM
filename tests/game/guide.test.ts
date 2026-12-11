/**
 * 첫 판 안내: 제때 하나씩, 해 보이면 닫히고, 여섯 줄을 다 보이거나 판이 끝나면 굴에 남긴다. 번호는 손에 익힐 셋에만 단다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { Guide, type GuideFrame } from '@/game/guide';
import type { GuideHint, GuideId } from '@/game/state';
import { Enemies } from '@/sim/registry';
import { makeTestWorld, spawnTestEnemy } from '@/sim/testkit';

function rig(active = true) {
  const shown: Array<GuideHint | null> = [];
  let done = 0;
  const g = new Guide(active, {
    show: (h) => shown.push(h),
    text: (id: GuideId) => `안내 ${id}`,
    done: () => void done++,
  });
  const { world, player } = makeTestWorld();
  const frame: GuideFrame = { phase: 'combat', fightTime: 0, world, player, covered: false };
  return {
    g,
    world,
    player,
    frame,
    shown,
    get done() {
      return done;
    },
    current: () => shown.at(-1) ?? null,
    run(seconds: number, step = 0.1) {
      for (let t = 0; t < seconds; t += step) {
        frame.fightTime += step;
        g.update(frame, step);
      }
    },
  };
}

const enemyId = (): string => Enemies.all().find((d) => !d.id.startsWith('guide-'))!.id;

describe('첫 판 안내', () => {
  it('움직이기 → 쏘기 순으로 하나씩 뜬다', () => {
    const r = rig();
    r.run(0.5);
    expect(r.current()).toBeNull();
    r.run(0.3);
    expect(r.current()).toMatchObject({ id: 'move', index: 1, total: 3, text: '안내 move' });
    // 움직여 보이면 조금 뒤 닫힌다
    r.player.x += 200;
    r.run(2.5);
    expect(r.current()).toBeNull();
    r.run(2);
    expect(r.current()).toMatchObject({ id: 'shoot', index: 2, total: 3 });
  });

  it('번호는 손에 익힐 셋(움직이기 · 쏘기 · 회피)에만 단다: 제때 뜨는 안내는 번호가 없다', () => {
    const r = rig();
    r.run(1);
    r.g.dismiss();
    r.run(1.6);
    r.g.dismiss();
    r.run(1.6);
    const e = spawnTestEnemy(r.world, enemyId(), r.player.x + 200, r.player.y);
    e.crow = 0.3;
    r.run(0.2);
    expect(r.current()).toMatchObject({ id: 'crow', index: 0, total: 0 });
    r.g.dismiss();
    r.run(1.6);
    r.frame.fightTime = 20;
    r.run(0.2);
    expect(r.current()).toMatchObject({ id: 'dash', index: 3, total: 3 });
  });

  it('싸움이 첫 몸짓을 기다리는 동안 움직이기 안내는 닫히지 않고, 다음 안내도 뜨지 않는다', () => {
    const r = rig();
    r.frame.waiting = true;
    r.run(12);
    expect(r.current()?.id).toBe('move');
    r.g.dismiss();
    r.run(5);
    expect(r.current()).toBeNull();
    r.frame.waiting = false;
    r.run(1.7);
    expect(r.current()?.id).toBe('shoot');
  });

  it('해 보이지 않아도 7초면 닫힌다', () => {
    const r = rig();
    r.run(1);
    expect(r.current()?.id).toBe('move');
    r.run(7.2);
    expect(r.current()?.id).not.toBe('move');
  });

  it('가려 있는 동안(멈춤, 우두머리 쪽지)은 내린다', () => {
    const r = rig();
    r.run(1);
    expect(r.current()?.id).toBe('move');
    r.frame.covered = true;
    r.run(0.2);
    expect(r.current()).toBeNull();
    r.frame.covered = false;
    r.run(0.2);
    expect(r.current()?.id).toBe('move');
  });

  it('우는 닭이 가까이 오면 울음 안내', () => {
    const r = rig();
    r.run(1);
    expect(r.current()?.id).toBe('move');
    r.g.dismiss();
    r.run(1.6);
    expect(r.current()?.id).toBe('shoot');
    r.g.dismiss();
    r.run(1.6);
    expect(r.current()).toBeNull();
    const e = spawnTestEnemy(r.world, enemyId(), r.player.x + 200, r.player.y);
    e.crow = 0.3;
    r.run(0.2);
    expect(r.current()?.id).toBe('crow');
  });

  it('고르기 안내는 단계 올림 동안만', () => {
    const r = rig();
    r.frame.phase = 'levelup';
    r.run(0.1);
    expect(r.current()?.id).toBe('pick');
    r.frame.phase = 'combat';
    r.run(0.1);
    expect(r.current()?.id).not.toBe('pick');
  });

  it('그만 본다: 굴에 남기고 더 띄우지 않는다', () => {
    const r = rig();
    r.run(1);
    r.g.dismiss(true);
    expect(r.done).toBe(1);
    expect(r.g.enabled).toBe(false);
    r.run(30);
    expect(r.current()).toBeNull();
  });

  it('판이 끝나면 하나라도 보였을 때 굴에 남긴다', () => {
    const quiet = rig();
    quiet.g.runEnded();
    expect(quiet.done).toBe(0);
    const r = rig();
    r.run(1);
    r.g.runEnded();
    expect(r.done).toBe(1);
  });

  it('꺼진 안내는 아무것도 띄우지 않는다', () => {
    const r = rig(false);
    r.run(20);
    expect(r.shown).toHaveLength(0);
  });
});
