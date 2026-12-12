import { P } from '@/render/palette';
import { defineAffix } from '@/sim/registry';

/** 마지막 울음: 0.7초 전조 뒤 반지름 150 에 한 번 12 */
const LAST = Object.freeze({ radius: 150, delay: 0.7, damage: 12 });

/**
 * 한 맺힌. 쓰러지면서 마지막으로 운다: 쓰러진 자리에 새벽빛 원이 차오르고 0.7초 뒤 터진다.
 * 쓰러뜨린 자리에서 150 밖으로 나가면 된다.
 * 색이 dawnHot 이라 뒷소리가 받아 울지 않는다(진짜 울음이 아니다).
 */
export default defineAffix({
  id: 'hanmaechin',
  name: { ko: '한 맺힌' },
  desc: { ko: '쓰러지면서 마지막으로 운다.' },
  aura: { kind: 'dawn', color: P.dawnHot },
  minDepth: 20,
  onDeath(e, ctx) {
    ctx.zone(e, {
      x: e.x,
      y: e.y,
      shape: { kind: 'circle', r: LAST.radius },
      visual: 'dawn',
      color: P.dawnHot,
      delay: LAST.delay,
      duration: 0,
      damage: LAST.damage,
    });
  },
});
