/**
 * 실제 크기. 1280×720 밤 바탕에 닭 60마리 — 게임에서 보이는 그대로다. 전부 창고에서 구운 그림을 찍는다.
 * 가운데 밝은 자리는 밤손님 둘레의 빛을 흉내 낸 것.
 */
import { hash01 } from '@/core/math';
import { createSpriteBank } from '@/render/bake';
import type { Anim } from '@/render/look';
import { P } from '@/render/palette';
import { CAST } from '../cast';
import { cap, makeStage, shadow, shadowRadius } from '../lib';
import type { GallerySection } from '../lib';

const W = 1280;
const H = 720;
const COUNT = 60;

interface Bird {
  x: number;
  y: number;
  member: number;
  flip: boolean;
  phase: number;
  anim: Anim;
}

export const section: GallerySection = {
  id: 'crowd',
  title: '실제 크기',
  hint: '1280×720 에 60마리. 닭은 20~48px 로 보인다. 몇 마리는 전조·울음·공격 중이다.',
  order: 60,
  mount(host, env) {
    const bank = createSpriteBank(env.dpr);
    const pool = CAST.filter((c) => c.look.size <= 96);
    const birds: Bird[] = [];
    for (let i = 0; i < COUNT; i++) {
      const special: Anim[] = ['windup', 'crow', 'attack', 'idle', 'stun', 'hurt'];
      birds.push({
        x: 50 + hash01(i * 7 + 1) * (W - 100),
        y: 70 + hash01(i * 7 + 2) * (H - 110),
        // 병아리와 암탉이 많고 나머지는 드물다
        member: hash01(i * 7 + 3) < 0.34 ? (hash01(i * 7 + 4) < 0.5 ? 0 : 1) : Math.floor(hash01(i * 7 + 5) * pool.length),
        flip: hash01(i * 7 + 6) < 0.5,
        phase: hash01(i * 7 + 8) * 3,
        anim: i % 6 === 0 ? special[(i / 6) % special.length]! : 'walk',
      });
    }
    birds.sort((a, b) => a.y - b.y);
    void bank.prewarm(pool.map((c) => c.look));
    const s = makeStage(host, W, H, env.dpr);
    const stat = cap(s, '', 10, H - 20, 'dim');

    return (t) => {
      const { g } = s;
      g.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
      g.fillStyle = P.night;
      g.fillRect(0, 0, W, H);
      // 밤손님 둘레의 빛: 평평한 두 겹
      g.fillStyle = '#18223a';
      g.beginPath();
      g.arc(W / 2, H / 2, 250, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#222f4e';
      g.beginPath();
      g.arc(W / 2, H / 2, 170, 0, Math.PI * 2);
      g.fill();
      for (const b of birds) {
        const look = pool[b.member]!.look;
        const anim = env.anim ?? b.anim;
        const at = anim === 'windup' ? (t + b.phase) % 1.2 : anim === 'attack' ? (t + b.phase) % 0.8 : anim === 'hurt' ? (t + b.phase) % 0.6 : t + b.phase;
        const x = Math.round(b.x);
        const y = Math.round(b.y);
        shadow(g, x, y, shadowRadius(look));
        const f = bank.chicken(look, anim, at);
        g.save();
        g.translate(x, y);
        if (b.flip) g.scale(-1, 1);
        g.drawImage(f.img, -f.ax, -f.ay, f.w, f.h);
        g.restore();
      }
      const st = bank.stats();
      stat.textContent = `구운 장 ${st.frames} · ${(st.bytes / 1024 / 1024).toFixed(2)}MB`;
    };
  },
};
