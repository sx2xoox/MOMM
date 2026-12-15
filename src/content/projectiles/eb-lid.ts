import { P } from '@/render/palette';
import { defineProjectile } from '@/sim/registry';

/** 뚜껑이 떨어지며 치는 범위. 던지는 쪽은 같은 크기의 전조 원(delay = 체공 0.9)을 미리 깐다 */
export const LID_BLAST = 70;
/** 체공 시간. 던지는 쪽의 전조와 맞춘다 */
export const LID_AIRTIME = 0.9;

/**
 * 솥뚜껑 (docs/plan/bosses.md 5장 · 14.1). 뚜껑잡이가 쓰러지면 솥 반대쪽으로 날아간다.
 * 돌면서 던져져 떨어지고(0.9초), 떨어진 자리 둘레 70 을 친다. 날아가는 동안은 맞지 않는다.
 * 쏘는 쪽은 ctx.shoot 에 tx, ty 를 주고 그 자리에 전조 원을 깐다. damage 가 떨어질 때의 피해다.
 */
export default defineProjectile({
  id: 'eb.lid',
  look: { shape: 'ring', color: P.henBlack, core: P.ashDark, scale: 1.6, spin: 9 },
  radius: 30,
  motion: { kind: 'lob', airtime: LID_AIRTIME },
  onExpireEnemy(p, ctx) {
    const owner = ctx.world.getEnemy(p.ownerId);
    ctx.hurtPlayersIn(owner, p.x, p.y, LID_BLAST, p.damage);
    // 쇠뚜껑이 땅에 엎어지는 소리와 흙먼지
    ctx.fx('dust', p.x, p.y, { s: 1.8, c: P.ash });
    ctx.fx('shake', p.x, p.y, { s: 0.3 });
    ctx.fx('sfx', p.x, p.y, { str: 'kk_gaeng' });
  },
});
