/**
 * 출연진: 손으로 지은 생김새 16가지. 리그가 서로 다른 조합을 어떻게 받아 내는지 보는 견본이다.
 * 실제 적의 생김새는 src/content/enemies 에 있다. 여기 것은 그림 검사용이지만, 새 닭을 지을 때 베껴 가도 좋다.
 */
import type { ChickenLook } from '@/render/look';
import { P } from '@/render/palette';

export interface CastMember {
  id: string;
  name: string;
  look: ChickenLook;
}

export const CAST: readonly CastMember[] = [
  {
    id: 'byeongari',
    name: '병아리',
    look: { body: 'chick', size: 16, palette: { body: P.chick }, gait: 0.9 },
  },
  {
    id: 'amtak',
    name: '암탉',
    look: { body: 'hen', size: 30, palette: { body: P.henBrown, wing: P.henRust, tail: P.henRust }, pattern: 'laced', gait: 0.25 },
  },
  {
    id: 'jangdak',
    name: '장닭',
    look: {
      body: 'rooster',
      size: 40,
      palette: { body: P.henWhite, wing: '#e2b85c', tail: P.henGrey },
      comb: 'single',
      tail: 'sickle',
      eye: 'angry',
      gait: 0.55,
    },
  },
  {
    id: 'ssaumdak',
    name: '싸움닭',
    look: {
      body: 'tall',
      size: 48,
      palette: { body: P.henRust, wing: '#7c3a24', mark: '#e0a48c' },
      comb: 'spike',
      eye: 'angry',
      beak: 'hook',
      tail: 'stub',
      pattern: 'patchy',
      extras: [{ kind: 'spurs', amount: 0.8 }],
      gait: 0.85,
    },
  },
  {
    id: 'ureumdak',
    name: '울음닭',
    look: {
      body: 'rooster',
      size: 38,
      palette: { body: P.henCream, wing: P.ochre, tail: P.henRust },
      comb: 'crown',
      eye: 'crazed',
      tail: 'fan',
      extras: [{ kind: 'sack', amount: 0.85 }],
      gait: 0.4,
    },
  },
  {
    id: 'ogolgye',
    name: '오골계',
    look: {
      body: 'hen',
      size: 34,
      palette: { body: P.henBlack, comb: '#8f2f3c', beak: '#6f7482', leg: '#6f7482' },
      comb: 'rose',
      eye: 'dot',
      tail: 'fan',
      aura: { kind: 'shadow', color: P.shade },
      gait: 0.5,
    },
  },
  {
    id: 'dalgyalgwisin',
    name: '달걀귀신',
    look: { body: 'egg', size: 32, palette: { body: P.henWhite }, eye: 'none', extras: [{ kind: 'crack', amount: 0.6 }], gait: 0.2 },
  },
  {
    id: 'tongdak',
    name: '통닭',
    look: { body: 'roast', size: 34, palette: { body: P.batter }, pattern: 'batter', gait: 0.3 },
  },
  {
    id: 'ppyeodak',
    name: '뼈닭',
    look: { body: 'bone', size: 34, palette: { body: P.bone }, comb: 'single', tail: 'bone', eye: 'hollow', gait: 0.7 },
  },
  {
    id: 'dakbal',
    name: '닭발',
    look: { body: 'feet', size: 30, palette: { body: P.leg, mark: '#a86a22' }, gait: 0.6 },
  },
  {
    id: 'dakdaegari',
    name: '닭대가리',
    look: { body: 'head', size: 32, palette: { body: P.henWhite, wing: P.henCream }, comb: 'single', eye: 'crazed', beak: 'short', wattle: true },
  },
  {
    id: 'ssiamtak',
    name: '씨암탉',
    look: {
      body: 'fat',
      size: 46,
      palette: { body: P.henCream, wing: '#cfb47c', mark: P.henBrown },
      comb: 'rose',
      eye: 'sleepy',
      tail: 'stub',
      pattern: 'speckled',
      extras: [{ kind: 'eggBelt' }],
      gait: 0.05,
    },
  },
  {
    id: 'kkochi',
    name: '꼬치 창병',
    look: {
      body: 'hen',
      size: 34,
      palette: { body: P.henBrown, wing: P.henRust, tail: '#7c3a24' },
      comb: 'single',
      eye: 'angry',
      tail: 'stub',
      extras: [{ kind: 'skewer' }, { kind: 'bandana' }],
      gait: 0.75,
    },
  },
  {
    id: 'sottukkeong',
    name: '솥뚜껑 방패닭',
    look: {
      body: 'hen',
      size: 38,
      palette: { body: P.henGrey, wing: '#7f7a70' },
      comb: 'single',
      eye: 'sleepy',
      tail: 'fan',
      pattern: 'barred',
      extras: [{ kind: 'helmet' }, { kind: 'lidShield', amount: 0.7 }],
      gait: 0.15,
    },
  },
  {
    id: 'yangban',
    name: '양반닭',
    look: {
      body: 'rooster',
      size: 42,
      palette: { body: P.henWhite, wing: P.henCream, tail: P.henCream },
      comb: 'single',
      eye: 'closed',
      beak: 'long',
      tail: 'long',
      extras: [{ kind: 'gat' }],
      gait: 0.1,
    },
  },
  {
    id: 'udumeori',
    name: '금관 쓴 장닭',
    look: {
      body: 'rooster',
      size: 200,
      palette: { body: P.henWhite, wing: P.persimmon, tail: P.vermilion, mark: '#c9b68a' },
      comb: 'flame',
      eye: 'glow',
      beak: 'hook',
      tail: 'flame',
      pattern: 'barred',
      extras: [{ kind: 'crownGold' }, { kind: 'spurs', amount: 0.9 }],
      aura: { kind: 'dawn', color: P.dawn },
      gait: 0.4,
    },
  },
];

export const castLook = (id: string): ChickenLook => CAST.find((c) => c.id === id)!.look;
