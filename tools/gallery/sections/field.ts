/**
 * 한 판의 한 장면, 실제 크기. 1280×720 밤 바탕에 소품을 깔고 밤손님 여덟과 아군, 닭 떼를 세웠다.
 * 밤손님은 30px 안팎이다 — 여기서 서로, 그리고 닭과 헷갈리지 않아야 한다.
 * 그리는 순서(발 높이)와 그림자, 빛은 렌더러를 흉내 낸 것이다.
 */
import { hash01 } from '@/core/math';
import { createSpriteBank } from '@/render/bake';
import type { Anim, ChickenLook } from '@/render/look';
import { P } from '@/render/palette';
import type { PropRig } from '@/render/rigs/api';
import { allyRigs, creatureRigs, heldRigs, propRigs } from '@/render/rigs/index';
import { kit } from '@/render/rigs/kit';
import { CAST } from '../cast';
import { guestAt, lazy, poseAt, pulse } from '../guests';
import { cap, makeStage, shadow, shadowRadius } from '../lib';
import type { GallerySection } from '../lib';

const W = 1280;
const H = 720;

interface Item {
  y: number;
  draw(g: CanvasRenderingContext2D, t: number): void;
}

/** [소품, x, y, 씨앗] — 마당 한 켠처럼 놓았다 */
const PROPS: readonly (readonly [string, number, number, number])[] = [
  ['pojangmacha', 250, 190, 1],
  ['deungrong', 372, 232, 2],
  ['jangdok', 118, 286, 1],
  ['jangdok', 152, 304, 3],
  ['jangdok', 96, 318, 2],
  ['jipdeomi', 1100, 170, 1],
  ['jipdeomi', 1162, 204, 2],
  ['sure', 930, 150, 1],
  ['moitong', 760, 250, 1],
  ['hwaetdae', 600, 150, 2],
  ['ultari', 470, 120, 1],
  ['ultari', 520, 120, 2],
  ['ultari', 680, 120, 3],
  ['ultari', 730, 120, 1],
  ['gireumtong', 404, 330, 1],
  ['gireumtong', 432, 346, 2],
  ['dungji', 1010, 330, 1],
  ['aldeomi', 1090, 378, 2],
  ['bawi', 150, 560, 1],
  ['geuruteogi', 300, 610, 2],
  ['jajak', 60, 470, 1],
  ['jajak', 1226, 520, 3],
  ['seoksun', 1150, 610, 1],
  ['ppuri', 960, 640, 1],
  ['hwaro', 690, 420, 1],
  ['jangseungdol', 820, 560, 1],
  ['sotdae', 560, 590, 1],
];

/** [밤손님, 연장, x, y, 상태] */
const GUESTS: readonly (readonly [string, string, number, number, 'idle' | 'run' | 'dash' | 'hurt' | 'down'])[] = [
  ['jokjebi', 'saechong', 560, 340, 'run'],
  ['yeou', 'yeouguseul', 640, 300, 'idle'],
  ['bueongi', 'hwal', 720, 350, 'idle'],
  ['sak', 'ttakchong', 600, 400, 'run'],
  ['dokkaebi', 'tteokme', 500, 290, 'idle'],
  ['neoguri', 'deungjan', 760, 320, 'run'],
  ['dukkeobi', 'meokmul', 670, 470, 'hurt'],
  ['horangi', 'dambaetdae', 540, 460, 'idle'],
  ['jokjebi', 'nat', 880, 440, 'dash'],
  ['neoguri', 'horibyeong', 450, 420, 'down'],
];

/** [아군, x, y, 움직임] */
const ALLIES: readonly (readonly [string, number, number, number])[] = [
  ['heosuabi', 860, 300, 0],
  ['jangseung', 420, 520, 0],
  ['wisp', 610, 270, 0.5],
  ['geurimja', 770, 430, 1],
  ['paengi', 720, 520, 0.8],
  ['saekki', 520, 370, 1],
  ['banditbul', 690, 250, 0.3],
  ['dukkeobi_saekki', 640, 500, 1],
];

/** 닭이 서지 않을 자리: 밤손님 무리 한가운데 */
const clear = (x: number, y: number): boolean => Math.hypot((x - 640) / 1.5, y - 390) < 120;

function propShadow(g: CanvasRenderingContext2D, rig: PropRig): void {
  g.fillStyle = 'rgba(4,4,10,0.3)';
  g.beginPath();
  g.ellipse(0, 0, rig.w * 0.56, rig.w * 0.2, 0, 0, Math.PI * 2);
  g.fill();
}

export const section: GallerySection = {
  id: 'field',
  title: '한 장면',
  hint: '1280×720 실제 크기. 밤손님 여덟(족제비와 너구리는 둘씩), 아군 여덟, 소품, 닭 떼.',
  order: 110,
  mount(host, env) {
    const bank = createSpriteBank(env.dpr);
    const pool = CAST.filter((c) => c.look.size <= 64);
    void bank.prewarm(pool.map((c) => c.look));
    const s = makeStage(host, W, H, env.dpr);
    cap(s, '밤손님 ~30px · 닭 20~48px', 10, H - 20, 'dim');

    const items: Item[] = [];

    for (const [id, x, y, seed] of PROPS) {
      const rig = propRigs[id];
      if (!rig) continue;
      items.push({
        y,
        draw(g) {
          g.save();
          g.translate(x, y);
          propShadow(g, rig);
          rig.draw(g, kit, seed, 0);
          g.restore();
        },
      });
    }

    GUESTS.forEach(([id, tool, x, y, state], i) => {
      const rig = creatureRigs[id];
      if (!rig) return;
      const held = heldRigs[tool];
      items.push({
        y,
        draw(g, t) {
          const tt = t + i * 0.6;
          // 둘은 왼쪽을, 나머지는 닭이 몰려오는 바깥쪽을 겨눈다
          const out = Math.atan2(y - 390, x - 640);
          const aim = out + Math.sin(tt * 0.8) * 0.5;
          const dt = tt % 1.3;
          const pose = poseAt(tt, {
            aim,
            move: state === 'run' || state === 'dash' ? 1 : 0,
            dash: state === 'dash' && dt < 0.5 ? Math.max(0.01, dt / 0.5) : 0,
            hurt: state === 'hurt' ? pulse(tt, 1.2, 0.5) : 0,
            downed: state === 'down',
            recoil: state === 'idle' ? pulse(tt, 0.7, 0.14) : 0,
          });
          shadow(g, x, y, rig.height * 0.42);
          guestAt(g, rig, held, x, y, pose, 1, tool === 'hwal' ? (tt * 0.7) % 1 : 0);
        },
      });
    });

    ALLIES.forEach(([id, x, y, move], i) => {
      const rig = allyRigs[id];
      if (!rig) return;
      const facing: 1 | -1 = x >= 640 ? 1 : -1;
      items.push({
        y,
        draw(g, t) {
          const tt = t + i * 0.9;
          shadow(g, x, y, Math.max(5, rig.height * 0.3));
          g.save();
          g.translate(x, y);
          g.scale(facing, 1);
          rig.draw(g, poseAt(tt, { move, recoil: pulse(tt, 1.5, 0.2), aim: facing > 0 ? 0 : Math.PI, facing }), kit);
          g.restore();
        },
      });
    });

    // 닭 떼: 바깥에서 안으로 몰려든다
    const special: Anim[] = ['windup', 'crow', 'attack', 'hurt'];
    let placed = 0;
    for (let i = 0; placed < 46 && i < 400; i++) {
      const x = 40 + hash01(i * 11 + 1) * (W - 80);
      const y = 70 + hash01(i * 11 + 2) * (H - 100);
      if (clear(x, y)) continue;
      const look: ChickenLook = (hash01(i * 11 + 3) < 0.4 ? pool[hash01(i * 11 + 4) < 0.5 ? 0 : 1] : pool[Math.floor(hash01(i * 11 + 5) * pool.length)])!.look;
      const flip = x > 640;
      const phase = hash01(i * 11 + 6) * 3;
      const anim: Anim = placed % 7 === 0 ? special[(placed / 7) % special.length]! : 'walk';
      placed++;
      items.push({
        y,
        draw(g, t) {
          const a = env.anim ?? anim;
          const at = a === 'windup' ? (t + phase) % 1.2 : a === 'attack' ? (t + phase) % 0.8 : a === 'hurt' ? (t + phase) % 0.6 : t + phase;
          shadow(g, Math.round(x), Math.round(y), shadowRadius(look));
          const f = bank.chicken(look, a, at);
          g.save();
          g.translate(Math.round(x), Math.round(y));
          if (flip) g.scale(-1, 1);
          g.drawImage(f.img, -f.ax, -f.ay, f.w, f.h);
          g.restore();
        },
      });
    }
    items.sort((a, b) => a.y - b.y);

    return lazy(s, (t) => {
      const { g } = s;
      g.setTransform(s.dpr, 0, 0, s.dpr, 0, 0);
      g.fillStyle = P.night;
      g.fillRect(0, 0, W, H);
      // 밤손님 둘레의 빛: 평평한 두 겹
      g.fillStyle = '#18223a';
      g.beginPath();
      g.ellipse(640, 390, 330, 250, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#222f4e';
      g.beginPath();
      g.ellipse(640, 390, 230, 170, 0, 0, Math.PI * 2);
      g.fill();
      // 등롱·화로·포장마차의 더운 빛 자리
      g.fillStyle = 'rgba(255,170,90,0.07)';
      for (const [x, y, r] of [[372, 232, 90], [690, 420, 70], [250, 190, 130]] as const) {
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
      for (const it of items) it.draw(g, t);
    });
  },
};
