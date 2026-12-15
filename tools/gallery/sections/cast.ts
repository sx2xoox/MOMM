/** 출연진 16. 위: 두 배로 키워 본 것(우두머리는 제 크기). 아래: 실제 크기, 밤과 종이 위. */
import type { Anim } from '@/render/look';
import { CAST } from '../cast';
import { cap, chickenAt, loopTime, makeStage, shadow, shadowRadius, wipe } from '../lib';
import type { GallerySection } from '../lib';

/** 고정하지 않으면 이 순서로 동작을 돌려 본다 */
const CYCLE: readonly Anim[] = ['idle', 'walk', 'walk', 'windup', 'attack', 'walk', 'crow', 'hurt', 'stun'];
const BEAT = 1.6;

const COLS = 5;
const CELL_W = 196;
const CELL_H = 168;
const BOSS_W = 520;

export const section: GallerySection = {
  id: 'cast',
  title: '출연진',
  hint: '손으로 지은 생김새 16가지. 동작이 차례로 바뀐다(?anim=windup 처럼 고정할 수 있다).',
  order: 30,
  mount(host, env) {
    const small = CAST.filter((c) => c.look.size <= 96);
    const boss = CAST.filter((c) => c.look.size > 96);
    const rows = Math.ceil(small.length / COLS);
    const gridH = rows * CELL_H + 10;
    const stripH = 96;
    const w = COLS * CELL_W + BOSS_W;
    const h = gridH + stripH * 2;
    const s = makeStage(host, w, h, env.dpr);
    small.forEach((c, i) => {
      const x = (i % COLS) * CELL_W + CELL_W / 2;
      const y = Math.floor(i / COLS) * CELL_H + CELL_H - 22;
      cap(s, `${c.name} · ${c.look.body} ${c.look.size}`, x, y + 2, 'center');
    });
    boss.forEach((c) => cap(s, `${c.name} · ${c.look.body} ${c.look.size} (제 크기)`, COLS * CELL_W + BOSS_W / 2, gridH - 20, 'center'));
    cap(s, '실제 크기', 10, gridH + 6, 'head');
    cap(s, '실제 크기 · 종이 위', 10, gridH + stripH + 6, 'ink');
    const tag = cap(s, '', COLS * CELL_W + 14, 10, 'head');

    return (t) => {
      const { g } = s;
      wipe(s, [0, gridH + stripH, w, stripH]);
      const anim = env.anim ?? CYCLE[Math.floor(t / BEAT) % CYCLE.length]!;
      const at = env.anim ? loopTime(anim, t) : loopTime(anim, t % BEAT);
      tag.textContent = `지금: ${anim}`;
      small.forEach((c, i) => {
        const x = (i % COLS) * CELL_W + CELL_W / 2 - 10;
        const y = Math.floor(i / COLS) * CELL_H + CELL_H - 34;
        shadow(g, x, y, shadowRadius(c.look) * 2);
        chickenAt(g, c.look, x, y, anim, at, 2);
      });
      boss.forEach((c) => {
        const x = COLS * CELL_W + BOSS_W / 2 - 10;
        const y = gridH - 60;
        shadow(g, x, y, shadowRadius(c.look));
        chickenAt(g, c.look, x, y, anim, at, 1);
      });
      // 실제 크기 띠: 왼쪽 보기도 섞는다
      let x = 60;
      CAST.forEach((c, i) => {
        const zoom = c.look.size > 96 ? 0.32 : 1;
        const step = Math.max(44, c.look.size * zoom * 1.5 + 14);
        for (let k = 0; k < 2; k++) {
          const y = gridH + stripH * k + stripH - 16;
          shadow(g, x, y, shadowRadius(c.look) * zoom, k === 1);
          chickenAt(g, c.look, x, y, 'walk', t + i * 0.13, zoom, i % 3 === 2);
        }
        x += step;
      });
    };
  },
};
