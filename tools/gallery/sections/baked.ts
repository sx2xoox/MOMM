/**
 * 구운 그림과 바로 그린 그림을 나란히. 같아 보여야 한다.
 * 왼쪽 = 바로 그림(live), 오른쪽 = 구운 그림(baked). 아래 줄은 네 배로 키운 것(픽셀 그대로).
 */
import { createSpriteBank } from '@/render/bake';
import type { Anim } from '@/render/look';
import { animFrame, frameTime } from '@/render/rigs/chicken';
import { CAST } from '../cast';
import { cap, chickenAt, loopTime, makeStage, wipe } from '../lib';
import type { GallerySection } from '../lib';

const IDS = ['byeongari', 'amtak', 'jangdak', 'ogolgye', 'tongdak', 'ppyeodak', 'kkochi', 'yangban'];
const ANIMS_SHOWN: readonly Anim[] = ['walk', 'windup', 'attack'];
const CELL_W = 150;
const ROW_H = 78;
const BIG_H = 240;
const TOP = 24;

export const section: GallerySection = {
  id: 'baked',
  title: '구운 그림',
  hint: '칸마다 왼쪽이 바로 그린 것, 오른쪽이 구운 것. 구운 쪽이 흐리거나 밀려 있으면 굽는 쪽이 틀린 것이다.',
  order: 50,
  mount(host, env) {
    const bank = createSpriteBank(env.dpr);
    const members = IDS.map((id) => CAST.find((c) => c.id === id)!);
    const w = members.length * CELL_W;
    const h = TOP + ANIMS_SHOWN.length * ROW_H + BIG_H + 30;
    const s = makeStage(host, w, h, env.dpr);
    members.forEach((m, i) => cap(s, m.name, i * CELL_W + CELL_W / 2, 6, 'head center'));
    ANIMS_SHOWN.forEach((a, r) => cap(s, a, 6, TOP + r * ROW_H + 4, 'dim'));
    const stat = cap(s, '', 8, h - 20, 'dim');
    cap(s, '세 배 · 픽셀 그대로 · 번쩍임 포함', 6, TOP + ANIMS_SHOWN.length * ROW_H + 6, 'dim');

    // 키워 볼 때 쓸 작은 캔버스(제 크기로 그린 뒤 픽셀 그대로 늘린다)
    const PW = 66;
    const PH = 60;
    const ZOOM = 3;
    const probe = document.createElement('canvas');
    probe.width = Math.round(PW * env.dpr);
    probe.height = Math.round(PH * env.dpr);
    const pg = probe.getContext('2d')!;
    const bigIds = ['amtak', 'jangdak', 'kkochi'];
    const bigMembers = bigIds.map((id) => CAST.find((c) => c.id === id)!);
    const bigTop = TOP + ANIMS_SHOWN.length * ROW_H + 30;
    bigMembers.forEach((m, i) => {
      cap(s, `${m.name} · 바로 그림`, i * 400 + 20 + (PW * ZOOM) / 2, bigTop - 4, 'dim center');
      cap(s, `${m.name} · 구운 그림`, i * 400 + 20 + PW * ZOOM + 4 + (PW * ZOOM) / 2, bigTop - 4, 'dim center');
    });

    return (t) => {
      const { g } = s;
      wipe(s);
      members.forEach((m, i) => {
        const cx = i * CELL_W + CELL_W / 2;
        ANIMS_SHOWN.forEach((a, r) => {
          const feet = TOP + (r + 1) * ROW_H - 12;
          const at = loopTime(a, t);
          // 바로 그린 쪽도 구운 장과 같은 시각의 자세로 세운다(둘이 똑같아야 하므로)
          const still = frameTime(m.look, a, animFrame(m.look, a, at));
          chickenAt(g, m.look, cx - 34, feet, a, still);
          const f = bank.chicken(m.look, a, at);
          g.drawImage(f.img, cx + 34 - f.ax, feet - f.ay, f.w, f.h);
        });
      });
      // 세 배: 1.2초마다 번쩍임을 섞는다
      const flash = Math.floor(t / 1.2) % 3 === 2;
      bigMembers.forEach((m, i) => {
        const a: Anim = 'walk';
        const still = frameTime(m.look, a, animFrame(m.look, a, t));
        for (let k = 0; k < 2; k++) {
          pg.setTransform(env.dpr, 0, 0, env.dpr, 0, 0);
          pg.clearRect(0, 0, PW, PH);
          if (k === 0) {
            chickenAt(pg, m.look, 36, PH - 6, a, still, 1, false, flash ? 1 : 0);
          } else {
            const f = bank.chicken(m.look, a, t, flash);
            pg.drawImage(f.img, 36 - f.ax, PH - 6 - f.ay, f.w, f.h);
          }
          g.save();
          g.imageSmoothingEnabled = false;
          g.drawImage(probe, i * 400 + 20 + k * (PW * ZOOM + 4), bigTop + 12, PW * ZOOM, PH * ZOOM);
          g.restore();
        }
      });
      const st = bank.stats();
      stat.textContent = `구운 장 ${st.frames} · ${(st.bytes / 1024 / 1024).toFixed(2)}MB · 구운 횟수 ${st.bakes} · 배율 ${bank.pixelRatio}`;
    };
  },
};
