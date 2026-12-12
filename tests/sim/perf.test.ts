/**
 * 빠르기: 닭 500마리 + 탄 800발이 떠 있는 싸움터에서 한 틱이 평균 4ms 를 넘지 않아야 한다.
 * 기준 콘텐츠의 닭(걷고, 쏘고, 돌진하고, 우는 것들)을 섞어 세우고, 탄은 틱마다 800발로 채운다.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import type { InputFrame } from '@/input/types';
import { giveCard, giveSkill } from '@/sim';
import type { SimPlayer } from '@/sim/internal';
import { enemyCtx, input, makeTestWorld, playerCtx } from '@/sim/testkit';

const CHICKENS = 500;
const BULLETS = 800;
const KINDS = ['byeongari', 'byeongari', 'byeongari', 'amtak', 'amtak', 'jangdak', 'ureumdak', 'moijumeoni'];
const BUDGET_MS = 4;

describe('빠르기', () => {
  it(`닭 ${CHICKENS}마리 + 탄 ${BULLETS}발: 한 틱 평균 ${BUDGET_MS}ms 미만`, () => {
    // 체력 배율을 크게 잡아 닭이 줄지 않게 한다 (재는 내내 500마리)
    const { world, player } = makeTestWorld({ seed: 5, spec: { hpMul: 1e6, nodeIndex: 7 } });
    const p = player as SimPlayer;
    giveSkill(player, 'jwibulnori');
    // 타격마다 훅이 도는 패. 불똥은 화상 세기가 체력 배율(lv)을 따라가 1e6 배 닭도 태워 없애므로 쓰지 않는다
    giveCard(player, 'bujikkaengi');
    giveCard(player, 'gwansol');
    world.maxEnemies = CHICKENS + 50;
    const ectx = enemyCtx(world);
    const hw = world.arena.w / 2 - 60;
    const hh = world.arena.h / 2 - 60;
    const rng = world.rng.fork('perf');
    for (let i = 0; i < CHICKENS; i++) {
      ectx.spawn(KINDS[i % KINDS.length], rng.range(-hw, hw), rng.range(-hh, hh), { spawnT: 0 });
    }
    expect(world.enemies.length).toBe(CHICKENS);

    const pctx = playerCtx(player);
    const frame: InputFrame = input({ fire: true, mx: 1 });
    const frames = [frame];
    const shooter = world.enemies[0];
    function topUp(tick: number): void {
      // 밤손님의 탄과 닭의 탄을 반반으로 채운다
      let k = 0;
      while (world.liveProjectiles < BULLETS) {
        const a = tick * 0.37 + k * 2.399;
        if ((k & 1) === 0) pctx.shoot({ proj: 'p.pebble', x: rng.range(-hw, hw), y: rng.range(-hh, hh), angle: a, speed: 300, damage: 1, range: 900, raw: true });
        else ectx.shoot(shooter, { proj: 'eb.pellet', x: rng.range(-hw, hw), y: rng.range(-hh, hh), angle: a, speed: 160, damage: 1, range: 900 });
        k++;
      }
    }
    function tick(t: number): void {
      p.iframes = 1;
      frame.mx = Math.cos(t * 0.01);
      frame.my = Math.sin(t * 0.01);
      frame.aim = t * 0.05;
      topUp(t);
      world.step(frames);
      world.fx.length = 0;
    }

    // 데우기: JIT 가 자리를 잡고, 풀이 찰 때까지
    for (let t = 0; t < 240; t++) tick(t);
    expect(world.enemies.length).toBe(CHICKENS);
    expect(world.liveProjectiles).toBeGreaterThan(BULLETS * 0.9);

    // 세 번 재서 가장 좋은 값을 본다 (다른 일에 밀린 순간을 걸러 낸다)
    const N = 240;
    const runs: number[] = [];
    let worst = 0;
    let t = 240;
    for (let r = 0; r < 3; r++) {
      const t0 = performance.now();
      for (let i = 0; i < N; i++) {
        const s = performance.now();
        tick(t++);
        const d = performance.now() - s;
        if (d > worst) worst = d;
      }
      runs.push((performance.now() - t0) / N);
    }
    const best = Math.min(...runs);
    console.log(
      `[perf] 닭 ${world.enemies.length} · 탄 ${world.liveProjectiles} · 장판 ${world.zones.length}: 틱 평균 ${runs.map((x) => x.toFixed(2)).join(' / ')} ms (가장 느린 틱 ${worst.toFixed(1)} ms)`,
    );
    expect(world.enemies.length).toBe(CHICKENS);
    expect(best).toBeLessThan(BUDGET_MS);
  });
});
