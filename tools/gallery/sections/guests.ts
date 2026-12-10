/** 밤손님 8. 줄마다 한 손님: 연장 셋을 들고 한 바퀴 겨누기 · 달리기 · 회피 · 피격 · 반동 · 쓰러짐. 아래는 실제 크기. */
import { P } from '@/render/palette';
import { creatureRigs, heldRigs } from '@/render/rigs/index';
import { GUESTS, guestAt, poseAt, pulse } from '../guests';
import { cap, makeStage, shadow, wipe } from '../lib';
import type { GallerySection } from '../lib';

/** 손님마다 들려 볼 연장 셋 */
const HOLDS: Record<string, readonly [string, string, string]> = {
  jokjebi: ['saechong', 'hwaseung', 'nat'],
  yeou: ['yeouguseul', 'buchae', 'bangul'],
  bueongi: ['hwal', 'godeureum', 'banditbul'],
  sak: ['ttakchong', 'dadeumi', 'solip'],
  dokkaebi: ['buk', 'tteokme', 'malttuk'],
  neoguri: ['deungjan', 'horibyeong', 'yeopjeon'],
  dukkeobi: ['meokmul', 'busitdol', 'kkwaenggwari'],
  horangi: ['dambaetdae', 'geomungo', 'dokkaebibul'],
};

const ZOOM = 3;
const CELL_W = 150;
const CELL_H = 138;
const LEFT = 70;
const TOP = 24;
const COLS = ['한 바퀴 겨누기', '', '', '달리기', '회피', '피격', '반동', '쓰러짐'];
const STRIP = 84;

export const section: GallerySection = {
  id: 'guests',
  title: '밤손님',
  hint: '세 배로 키운 모습. 연장은 조준을 따라 돌고 몸은 좌우로만 뒤집힌다. 맨 아래 두 줄은 실제 크기(밤 · 종이).',
  order: 70,
  mount(host, env) {
    const w = LEFT + COLS.length * CELL_W;
    const gridH = TOP + GUESTS.length * CELL_H;
    const h = gridH + STRIP * 2;
    const s = makeStage(host, w, h, env.dpr);
    COLS.forEach((c, i) => c && cap(s, c, LEFT + i * CELL_W + (i === 0 ? CELL_W * 1.5 : CELL_W / 2), 6, 'head center'));
    GUESTS.forEach((c, r) => {
      const rig = creatureRigs[c.id];
      cap(s, c.name, 10, TOP + r * CELL_H + 12, 'head');
      cap(s, rig ? `키 ${rig.height}` : '리그 없음', 10, TOP + r * CELL_H + 28, 'dim');
      if (rig) cap(s, `손 ${rig.hand.x}, ${rig.hand.y}`, 10, TOP + r * CELL_H + 42, 'dim');
    });
    cap(s, '실제 크기', 10, gridH + 6, 'head');
    cap(s, '실제 크기 · 종이 위', 10, gridH + STRIP + 6, 'ink');

    return (t) => {
      const { g } = s;
      wipe(s, [0, gridH + STRIP, w, STRIP]);
      GUESTS.forEach((c, r) => {
        const rig = creatureRigs[c.id];
        if (!rig) return;
        const holds = HOLDS[c.id]!;
        const feet = TOP + (r + 1) * CELL_H - 26;
        const cx = (col: number): number => LEFT + col * CELL_W + CELL_W / 2;
        const rx = rig.height * 0.42 * ZOOM;
        // 한 바퀴 겨누기: 연장 셋이 서로 다른 각도에서 돈다
        holds.forEach((id, i) => {
          const aim = t * 0.9 + i * 2.1;
          shadow(g, cx(i), feet, rx);
          guestAt(g, rig, heldRigs[id], cx(i), feet, poseAt(t + i, { aim, recoil: pulse(t + i * 0.3, 1.1, 0.14), move: i === 2 ? 0.35 : 0 }), ZOOM, i === 0 ? (t * 0.7) % 1 : 0);
        });
        const hold = heldRigs[holds[0]];
        shadow(g, cx(3), feet, rx);
        guestAt(g, rig, hold, cx(3), feet, poseAt(t, { move: 1 }), ZOOM);
        shadow(g, cx(4), feet, rx);
        const dt = t % 1.1;
        guestAt(g, rig, hold, cx(4), feet, poseAt(t, { move: 1, dash: dt < 0.5 ? Math.max(0.01, dt / 0.5) : 0 }), ZOOM);
        shadow(g, cx(5), feet, rx);
        guestAt(g, rig, hold, cx(5), feet, poseAt(t, { hurt: pulse(t, 1.2, 0.5) }), ZOOM);
        shadow(g, cx(6), feet, rx);
        guestAt(g, rig, hold, cx(6), feet, poseAt(t, { recoil: pulse(t, 0.5, 0.2) }), ZOOM);
        shadow(g, cx(7), feet, rx);
        guestAt(g, rig, hold, cx(7), feet, poseAt(t, { downed: true }), ZOOM);
      });
      // 실제 크기: 가만히 · 달리기(왼쪽 보기) · 회피 · 쓰러짐
      for (let k = 0; k < 2; k++) {
        const y = gridH + STRIP * k + STRIP - 18;
        GUESTS.forEach((c, i) => {
          const rig = creatureRigs[c.id];
          if (!rig) return;
          const hold = heldRigs[HOLDS[c.id]![0]];
          const x0 = 80 + i * 148;
          const sr = rig.height * 0.42;
          shadow(g, x0, y, sr, k === 1);
          guestAt(g, rig, hold, x0, y, poseAt(t + i, { aim: Math.sin(t * 0.7 + i) * 0.5 }), 1);
          shadow(g, x0 + 46, y, sr, k === 1);
          guestAt(g, rig, hold, x0 + 46, y, poseAt(t + i, { move: 1, aim: Math.PI + Math.sin(t + i) * 0.4 }), 1);
          shadow(g, x0 + 92, y, sr, k === 1);
          guestAt(g, rig, hold, x0 + 92, y, poseAt(t + i, { downed: true }), 1);
        });
      }
      g.fillStyle = P.night;
    };
  },
};
