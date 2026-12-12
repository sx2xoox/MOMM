/**
 * 싸움 밖의 고르기를 대신 해 주는 손. 길목을 고르고, 보상을 집고, 장터에서 사고, 쉼터에서 쉰다.
 *
 * 쓰는 곳: 봇이 판 하나를 처음부터 끝까지 도는 시험과 밸런스 재기, 그리고 함께하기에서
 * 고를 시간이 다 된 손님 몫을 방장이 대신 정할 때. 난수를 쓰지 않으므로 같은 판이면 같은 것을 고른다.
 */
import { Cards } from '../registry';
import type { MapNode, Player, UpgradeOption } from '../types';
import type { Run } from './run';

const RANK_SCORE = { pi: 30, tti: 38, kkut: 48, gwang: 56 } as const;

function hpShare(p: Player): number {
  return p.maxHp > 0 ? p.hp / p.maxHp : 1;
}

/** 고를 것 하나의 값어치. 클수록 먼저 집는다 */
export function optionScore(opt: UpgradeOption, p: Player): number {
  switch (opt.kind) {
    case 'awakenWeapon':
    case 'awakenSkill':
      return 100;
    case 'skill':
      return p.skills.length < 2 ? 62 : 42;
    case 'weaponUp':
      return 52;
    case 'skillUp':
      return 46;
    case 'card': {
      const def = Cards.find(opt.id);
      return def === undefined ? 0 : RANK_SCORE[def.rank];
    }
    case 'weaponSwap':
    case 'skillSwap':
      return 5;
    case 'boon':
      if (opt.id === 'heal') return hpShare(p) < 0.5 ? 70 : 20;
      return opt.id === 'maxHp' ? 16 : 10;
  }
}

function best(options: readonly UpgradeOption[], p: Player): number {
  let at = -1;
  let top = -Infinity;
  for (let i = 0; i < options.length; i++) {
    const s = optionScore(options[i], p);
    if (s > top) {
      top = s;
      at = i;
    }
  }
  return at;
}

function nodeScore(node: MapNode, p: Player): number {
  const hp = hpShare(p);
  const hurt = hp < 0.45;
  switch (node.kind) {
    case 'rest':
      return hurt ? 10 : hp < 0.75 ? 5 : 2;
    case 'shop':
      return hurt ? (p.coins >= 25 ? 7 : 3) : p.coins >= 60 ? 6 : 1;
    case 'chest':
      return 6.5;
    case 'event':
      return hurt ? 4 : 4.5;
    case 'hunt':
      return hp > 0.7 ? 7 : hurt ? 0 : 3;
    case 'fight':
      return hurt ? 2 : 4;
    case 'boss':
      return 1;
  }
}

/**
 * 싸움 밖의 고르기를 한 번 한다. 무엇인가 했으면 true.
 * 싸우는 중이거나 판이 끝났거나, 남의 기기를 기다리는 중이면 false.
 */
export function pilotStep(run: Run): boolean {
  switch (run.phase) {
    case 'story':
      return run.ackStory();
    case 'map': {
      const p = run.world.localPlayer();
      let pick: MapNode | null = null;
      let top = -Infinity;
      for (const n of run.choices()) {
        const s = nodeScore(n, p);
        if (s > top) {
          top = s;
          pick = n;
        }
      }
      return pick !== null && run.pickNode(pick.id);
    }
    case 'levelup':
    case 'offer':
      return pilotOffer(run);
    default:
      return false;
  }
}

function pilotOffer(run: Run): boolean {
  const offer = run.offer;
  const p = run.world.bySlot[run.offerSlot];
  if (offer === null || p === undefined) return false;
  switch (offer.kind) {
    case 'levelup':
    case 'reward': {
      const i = best(offer.options, p);
      return i >= 0 ? run.choose(i) : run.skipOffer();
    }
    case 'shop': {
      // 다쳤으면 홍시부터, 그다음 값어치가 높은 것부터 살 수 있는 만큼
      const heal = offer.items.findIndex((it) => !it.sold && it.option.kind === 'heal');
      if (heal >= 0 && hpShare(p) < 0.6 && run.buy(heal)) return true;
      let at = -1;
      let top = 0;
      for (let i = 0; i < offer.items.length; i++) {
        const it = offer.items[i];
        const k = it.option.kind;
        if (it.sold || it.price > p.coins || k === 'heal' || k === 'removeCard' || k === 'reroll') continue;
        const s = optionScore(it.option as UpgradeOption, p);
        if (s > top) {
          top = s;
          at = i;
        }
      }
      if (at >= 0 && run.buy(at)) return true;
      return run.leaveOffer();
    }
    case 'rest':
      if (offer.canHeal && hpShare(p) < 0.65 && run.restChoose('heal')) return true;
      if (offer.canTrain && run.restChoose('train')) return true;
      if (offer.canHeal && run.restChoose('heal')) return true;
      return run.leaveOffer();
    case 'event': {
      if (offer.resolved !== null) return run.eventDone();
      for (let i = 0; i < 8; i++) if (run.eventChoose(i)) return true;
      return run.leaveOffer();
    }
  }
}

/** 싸움이 시작되거나 판이 끝날 때까지 싸움 밖의 고르기를 이어서 한다. 한 번이라도 했으면 true */
export function pilotUntilCombat(run: Run): boolean {
  let did = false;
  for (let guard = 0; guard < 400 && pilotStep(run); guard++) did = true;
  return did;
}
