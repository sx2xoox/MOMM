import { defineMutator } from '@/sim/registry';

/** 울음 장. 판 진행 층이 싸움 길목의 목표를 늘 울음 끊기(silence)로 정한다(allSilence). 사냥 · 우두머리 길목은 그대로다. */
export default defineMutator({
  id: 'ureumjang',
  kind: 'whim',
  name: { ko: '울음 장' },
  desc: { ko: '여느 싸움이 전부 울음 끊기다.' },
  detail: [{ ko: '싸움 길목의 목표가 늘 울음 끊기' }, { ko: '깃털 +15%' }],
  bounty: 0.15,
  unlock: 'ach.keunmok',
  apply(mods) {
    mods.flags.allSilence = true;
  },
});
