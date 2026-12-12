import { defineAffix } from '@/sim/registry';

/** 먼지를 남기는 간격(초)과, 그 사이에 이만큼은 움직여야 "걷는 중"으로 친다 */
const DUST_EVERY = 0.25;
const DUST_MOVED = 6;

/**
 * 날쌘. 걸음만 빨라진다. 수식어의 기본형.
 * 기운 고리가 없는 대신 움직이는 동안 0.25초마다 발밑에 먼지를 남겨, 무리 속에서도 빠른 닭이 눈에 띈다.
 */
export default defineAffix({
  id: 'nalssaen',
  name: { ko: '날쌘' },
  desc: { ko: '걸음이 빠르다.' },
  speedMul: 1.35,
  onTick(e, ctx) {
    const d = e.data;
    if (d.ns_t === undefined) {
      d.ns_t = ctx.time + DUST_EVERY;
      d.ns_x = e.x;
      d.ns_y = e.y;
      return;
    }
    if (ctx.time < d.ns_t) return;
    d.ns_t = ctx.time + DUST_EVERY;
    const moved = Math.hypot(e.x - (d.ns_x ?? e.x), e.y - (d.ns_y ?? e.y));
    d.ns_x = e.x;
    d.ns_y = e.y;
    if (moved >= DUST_MOVED) ctx.fx('dust', e.x, e.y + e.radius * 0.5, { s: 0.5 });
  },
});
