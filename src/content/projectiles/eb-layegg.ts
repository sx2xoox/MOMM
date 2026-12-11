import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';
import { bossOf } from '../bosses/_kit';

/**
 * 낳는 알 (알할멈의 알비, docs/plan/bosses.md 3장 · 14.1). 던져서 1.1초 뒤에 떨어진다. 치지 않는다.
 * 떨어진 자리에 품은알이 선다. 무리 없이 떨어진 알이라 곯지 않는다: 하나씩 깨야 한다.
 * 우두머리가 없거나 쓰러지는 중이면 껍데기만 흩어진다. 전조 원(henCream)은 던지는 쪽이 깐다.
 */
export default defineProjectile({
  id: 'eb.layegg',
  look: { shape: 'egg', color: P.henCream, scale: 0.9 },
  radius: 12,
  motion: { kind: 'lob', airtime: 1.1 },
  onExpireEnemy(p, ctx) {
    const b = bossOf(ctx.world);
    if (b === null || b.hp <= 0) {
      ctx.fx('shell', p.x, p.y, { n: 5, c: P.henCream });
      return;
    }
    ctx.spawn('pumeunal', p.x, p.y, { spawnT: 0.2 });
    ctx.fx('dust', p.x, p.y, { s: 0.7 });
  },
});
