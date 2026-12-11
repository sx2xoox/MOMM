import { defineWeapon } from '@/sim/registry';

/** 총구에서 옆으로 비키는 거리 · 바깥으로 벌리는 각 · 안으로 휘는 빠르기(rad/초) */
const SIDE = 12;
const SPLAY = 0.16;
const TURN = 0.9;

/**
 * 다듬이 방망이. 오른손 · 왼손을 번갈아 던진다. 방망이(p.club)는 바깥으로 벌어졌다가 안으로 휘어 260쯤에서 조준선을 가로지른다.
 * 왼손 오른손을 한 닭에 잇달아 맞히면 반드시 기절한다. "가끔 기절"이 운이 아니다.
 * 2단계 기절한 닭에 덤 · 3단계 하나를 지나 뒤의 닭도 · 4단계 기절이 길고 잦다 · 5단계 기절한 닭을 때리면 둘레가 울린다.
 * 각성(쥐도 새도 모르게): 기절한 닭이 쓰러지면 옆 닭도 기절한다.
 * 혼자 있는 닭에게 1초에 21.6 → 23.0 → 25.6 → 27.7 → 45.4. 우두머리는 기절이 짧아(0.35초) 이보다 낮다.
 */
export default defineWeapon({
  id: 'dadeumi',
  name: { ko: '다듬이 방망이' },
  desc: { ko: '방망이 둘을 번갈아 던진다.' },
  detail: [{ ko: '방망이 하나에 피해 9 · 1초에 2.4개' }, { ko: '좌우를 잇달아 맞은 닭은 기절 0.4초' }, { ko: '같은 닭은 2.5초에 한 번' }],
  element: 'phys',
  icon: { motif: 'dadeumi' },
  held: 'dadeumi',
  rate: 2.4,
  levels: [
    { desc: { ko: '기절한 닭은 방망이에 더 아프게 맞는다.' } },
    { desc: { ko: '방망이가 닭 하나를 지나 뒤의 닭도 친다.' } },
    { desc: { ko: '기절이 길어지고 더 자주 걸린다.' } },
    { desc: { ko: '기절한 닭을 때리면 둘레가 함께 울린다.' } },
  ],
  awaken: {
    requires: 'jwidosaedo',
    name: { ko: '홍두깨' },
    desc: { ko: '기절한 닭이 쓰러지면 옆 닭도 기절한다.' },
  },
  unlock: 'ach.sedaejjae',
  fire(ctx, ev) {
    const lv = ctx.level;
    // 짝수 발은 오른손, 홀수 발은 왼손
    const side = ev.shot % 2 === 0 ? 1 : -1;
    const s = Math.sin(ev.angle);
    const c = Math.cos(ev.angle);
    ctx.volley({
      proj: 'p.club',
      x: ev.x - s * SIDE * side,
      y: ev.y + c * SIDE * side,
      angle: ev.angle + SPLAY * side,
      speed: 560,
      damage: lv >= 5 ? 13 : lv >= 3 ? 10 : 9,
      range: 380,
      pierce: lv >= 3 ? 1 : 0,
      knockback: 90,
      args: [-TURN * side, side, lv, ctx.awakened ? 1 : 0],
    });
  },
});
