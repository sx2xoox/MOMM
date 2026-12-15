import { mix, P } from '@/render/palette';
import { defineBiome } from '@/sim/registry';

/**
 * 오경 — 부상. 동쪽 끝, 뿌리가 붉은 나무 한 그루 밑이다. 해가 여기서 뜬다고들 하고, 닭의 줄은 이 나무 밑에서 끝난다.
 * 큰 뿌리가 낮은 담처럼 누워 있다. 바닥에 불이 자주 깔리므로 소품은 적게, 길은 넓게 둔다.
 * 밤빛에 주사(cinnabar)가 배어 있고 빛은 새벽빛(dawnHot)이다 — 다른 경과 달리 동쪽이 이미 붉다.
 *
 * 선소리는 대장으로만 나온다(울음 끊기 길목에도 선다): 울음이 가장 빨리 차는 닭이 대장 표식을 달고 있다.
 * 무리: 선소리 + 뒷소리(대장부터, 울음도 끊긴다) / 선소리 + 순장닭(순장닭부터, 아니면 빠질 길을 보고).
 * 앞 경의 울음 가진 닭 넷(울음닭 · 호객꾼 · 민얼굴 · 홰치기)이 졸개로 섞여서, 오경에서는 무리마다 누군가 울고 있다.
 * 서자는 rank 'heir' 다(물려받으면 탄막을 편다).
 * 우두머리는 계룡과 가짜 봉황. 첫닭(끝 우두머리)과 어미(숨은 우두머리)는 판 진행 층이 이 뒤에 잇는다.
 * nodes 의 끝 99 는 "그 경 끝까지"다(우두머리 길목의 호위 무리도 이 표에서 짠다).
 */
export default defineBiome({
  id: 'ogyeong',
  act: 5,
  name: { ko: '오경' },
  place: { ko: '부상' },
  line: { ko: '동쪽 끝이다. 더 갈 데가 없다.' },
  ground: 'sunroot',
  ambient: {
    night: mix(P.nightDeep, P.cinnabar, 0.16),
    fog: mix(P.indigo, P.persimmon, 0.28),
    light: P.dawnHot,
  },
  props: [
    { prop: 'ppuri', density: 1.6 },
    { prop: 'hwaro', density: 1.0 },
    { prop: 'sotdae', density: 0.8 },
    { prop: 'jangseungdol', density: 0.6 },
    { prop: 'bawi', density: 0.6 },
    { prop: 'hwaetdae', density: 0.6 },
  ],
  spawns: [
    { enemy: 'seonsori', cost: 5, weight: 5, role: 'leader' },
    { enemy: 'bulti', cost: 1, weight: 10, role: 'minion' },
    { enemy: 'dwitsori', cost: 2, weight: 6, role: 'minion' },
    { enemy: 'hwaetbuldak', cost: 4, weight: 4 },
    { enemy: 'saetbyeol', cost: 3, weight: 3, nodes: [1, 99], role: 'minion' },
    { enemy: 'sunjangdak', cost: 3, weight: 3, nodes: [1, 99], role: 'minion' },
    { enemy: 'deoldoenyong', cost: 8, weight: 2, nodes: [2, 99] },
    { enemy: 'haemuri', cost: 8, weight: 2, nodes: [3, 99] },
    { enemy: 'buldak', cost: 2, weight: 2, role: 'minion' },
    { enemy: 'ureumdak', cost: 3, weight: 1, nodes: [2, 99], role: 'minion' },
    { enemy: 'hogaekkun', cost: 4, weight: 1, nodes: [2, 99], role: 'minion' },
    { enemy: 'mineolgul', cost: 4, weight: 1, nodes: [2, 99], role: 'minion' },
    { enemy: 'hwaechigi', cost: 4, weight: 1, nodes: [2, 99], role: 'minion' },
    { enemy: 'seoja', cost: 4, weight: 1, nodes: [3, 99], role: 'minion', rank: 'heir' },
    { enemy: 'ogolgye', cost: 3, weight: 1, nodes: [3, 99], role: 'minion' },
  ],
  elites: ['paru', 'samjokgye'],
  bosses: ['gyeryong', 'gajjabonghwang'],
  arena: { w: [2000, 2400], h: [1300, 1600] },
  jangdan: 2,
});
