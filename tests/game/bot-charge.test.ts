/**
 * 봇(개발 도구의 ?bot=1, tools/bot)이 모으는 연장을 쓸 줄 안다: 누르고 있다가 다 모이면 놓아 쏜다.
 * 예전 봇은 방아쇠를 놓지 않아 활이 한 발도 나가지 않았다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import { Weapons } from '@/sim/registry';
import { makeTestWorld } from '@/sim/testkit';
import { botInputs } from '../../tools/bot/bot';

function fight(charId: string, weaponId: string | undefined, seconds: number, holdForever = false) {
  const { world, log } = makeTestWorld({ seed: 5, idle: false, props: true, charId, weaponId, spec: { objective: 'purge', budget: 16 } });
  const p = world.players[0]!;
  const frames: ReturnType<typeof botInputs> = [];
  let shots = 0;
  let lastShots = 0;
  let maxCharge = 0;
  for (let tick = 0; tick < seconds * 60 && !log.cleared && !log.wiped; tick++) {
    botInputs(world, frames, 1);
    // 예전 봇: 방아쇠를 놓지 않는다
    if (holdForever) for (const f of frames) if (f) f.fire = true;
    world.step(frames);
    world.fx.length = 0;
    maxCharge = Math.max(maxCharge, p.weapon.charge);
    // shots 는 길목마다 0 으로 돌아가므로 늘어난 만큼만 센다
    if (p.weapon.shots > lastShots) shots += p.weapon.shots - lastShots;
    lastShots = p.weapon.shots;
  }
  return { shots, kills: p.kills, maxCharge, weapon: p.weapon.defId, cleared: log.cleared };
}

describe('봇과 모으는 연장', () => {
  it('부엉이 + 활: 다 모으면 놓아 쏜다', () => {
    expect(Weapons.get('hwal').mode).toBe('charge');
    const r = fight('bueongi', 'hwal', 60);
    console.log(`[bot] 부엉이 + 활: 쏜 수 ${r.shots} · 잡은 닭 ${r.kills} · ${r.cleared ? '이김' : '안 끝남'}`);
    expect(r.weapon).toBe('hwal');
    expect(r.maxCharge).toBeGreaterThan(0.5);
    expect(r.shots).toBeGreaterThan(8);
    expect(r.kills).toBeGreaterThan(0);
  });

  it('방아쇠를 놓지 않으면 활은 한 발도 나가지 않는다 (고치기 전의 봇)', () => {
    const r = fight('bueongi', 'hwal', 20, true);
    expect(r.maxCharge).toBe(1);
    expect(r.shots).toBe(0);
  });

  it('연사 연장은 그대로 누르고 쏜다 (모으기가 끼어들지 않는다)', () => {
    const r = fight('jokjebi', undefined, 20);
    expect(r.maxCharge).toBe(0);
    expect(r.shots).toBeGreaterThan(20);
  });
});
