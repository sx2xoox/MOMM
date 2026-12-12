import { TAU } from '@/core/math';
import { defineAlly } from '@/sim/registry';
import { ar } from '../skills/_lib';

/** 강강술래가 ctx.mem 에 적는 것(재주의 update 가 적고, 춤꾼 두뇌가 읽는다) */
export interface RingMem {
  /** 원이 돈 각도 · 반지름 · 춤꾼 수 */
  th?: number;
  R?: number;
  N?: number;
  /** 춤꾼이 치는 간격(초) · 피해 배율 */
  every?: number;
  mul?: number;
  /** 4단계: 맞지 않고 돈 정도 0..1. 늦은 소리에서 잦은 소리로 */
  sp?: number;
  /** 자리마다: 한 번이라도 섰는가 · 쓰러진 것을 처음 본 때 */
  filled?: Record<number, 1>;
  down?: Record<number, number>;
  /** 5단계: 여덟이 다 서서 재주를 빨리 돌리고 있는가 */
  full?: boolean;
  /** 비기: 꼬리 따기를 시작한 때 */
  tail?: number;
  /** 서 있는 춤꾼들이 받은 단계의 체력. 단계가 올라 체력이 늘면 그 차이를 서 있는 춤꾼에게도 준다 */
  hpAt?: number;
}

/** 늦은 소리의 원 */
export const RING_R = 70;
export const HIT_EVERY = 0.4;
const HIT_R = 20;

/**
 * 춤꾼(강강술래). 밤손님 둘레의 원 위 제 자리(data.i)에 서서 돈다. 자리 · 원의 크기 · 빠르기는 재주가 mem 에 적는다.
 * 0.4초마다 둘레 20 의 닭을 친다(피해 3, 밤손님 바깥쪽으로 밀어낸다). 체력이 있어 닭의 탄을 대신 맞고, 닿은 닭에 다친다(엔진).
 * data: i(자리 번호) · g(치기까지).
 */
export default defineAlly({
  id: 'chumkkun',
  name: { ko: '춤꾼' },
  rig: 'chumkkun',
  radius: 9,
  life: 60,
  hp: 24,
  brain(ally, ctx) {
    const m = ctx.mem as RingMem;
    const pl = ctx.player;
    const a = (m.th ?? 0) + (TAU * (ally.data.i ?? 0)) / (m.N ?? 4);
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const R = m.R ?? RING_R;
    ally.x = pl.x + ca * R;
    ally.y = pl.y + sa * R;
    ally.data.g = (ally.data.g ?? 0) - ctx.dt;
    if (ally.data.g > 0) return;
    ally.data.g = m.every ?? HIT_EVERY;
    const hits = ctx.hitCircle(ally.x, ally.y, ar(ctx, HIT_R), { damage: 3 * (m.mul ?? 1), element: 'moon', knockback: 70, dirX: ca, dirY: sa });
    if (hits > 0) {
      ally.anim = 'attack';
      ally.animT = 0;
    }
  },
});
