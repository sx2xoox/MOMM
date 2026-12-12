/**
 * 우두머리마다 부적의 차림. 콘텐츠의 bar(종이·먹·인장 글자·가장자리)는 그대로 두고, 그 위에 부적을 그리는 쪽이
 * 우두머리마다 다르게 할 것을 여기 적는다: 종이와 먹의 빛깔을 서로 갈리게 다시 고른 것, 인장의 빛과 꼴, 종이의 꼴,
 * 쓰러질 때의 끝맺음. 열둘이 한 줄에 서도 빛깔과 생김새로 갈린다 (모두 더운 색: DESIGN 6장, 닭의 것).
 *  - 새벽잡이: 누런 종이에 주사. 맨 처음 만나는 부적의 본보기라 바꾸지 않는다.
 *  - 가짜 봉황: 붉은 종이에 금 먹, 금 인장 (번쩍이는 가짜 금칠).
 *  - 첫닭: 흰 종이에 먹, 위아래에 붉은 괘선 두 줄 (어명). 쓰러질 때 인장이 갈라지고 새벽빛이 뚫고 나온다.
 *  - 달걀귀신: 잿빛 종이에 검은 먹.
 *  - 무정란: 껍데기처럼 금 간 가장자리.
 *  - 반반: 튀김옷 빛 종이에 짙은 양념 먹, 획이 두 가닥으로 갈렸다 (위는 양념, 아래는 튀김).
 *  - 알할멈: 갈색 달걀 껍데기 빛 종이에 크림빛 먹 (어미의 살구빛 종이와 갈린다).
 *  - 계룡: 옻칠한 검붉은 두루마리에 금 먹, 양 끝에 축.
 *  - 가마솥: 무쇠빛 종이에 감빛 불 (먹을 하얗게 바래지 않고 종이를 어둡게).
 *  - 흰닭: 흰 종이에 볏빛 붉은 먹.
 *  - 오골: 칼로 곧게 벤 검은 종이.
 *  - 어미: 살구빛 종이에 둥근 해 인장.
 */
import { mix, P } from '../../palette';

/** 종이의 꼴: 두루마리(양 끝 축) · 알껍데기(금 간 가장자리) · 칼(곧게 벤 끝) · 어명(붉은 괘선) */
export type PaperMotif = 'plain' | 'scroll' | 'shell' | 'blade' | 'edict';

export interface Dress {
  /** 콘텐츠의 종이·먹 빛깔 대신 (없으면 콘텐츠의 것) */
  paper?: string;
  ink?: string;
  /** 인장의 빛깔과 파낸 자리의 빛깔 (없으면 주사와 밝은 종이) */
  seal?: string;
  sealCut?: string;
  /** 둥근 인장 */
  sealRound?: boolean;
  motif: PaperMotif;
  /** 획의 아래 가닥을 이 빛깔로 (반반: 두 가닥으로 갈린 획) */
  split?: string;
  /** 쓰러질 때의 끝맺음: 'dawn' = 인장이 갈라지고 새벽빛이 뚫고 나온다 */
  finish?: 'burn' | 'dawn';
}

const PLAIN: Dress = { motif: 'plain', finish: 'burn' };

const GOLD = mix(P.dawn, P.dawnHot, 0.3);

export const DRESS: Readonly<Record<string, Dress>> = {
  saebyeokjabi: PLAIN,
  gajjabonghwang: { paper: mix(P.cinnabar, P.vermilion, 0.3), ink: GOLD, seal: mix(P.dawn, P.ochre, 0.25), sealCut: mix(P.cinnabar, P.ink, 0.2), motif: 'plain' },
  cheotdak: { motif: 'edict', finish: 'dawn' },
  dalgyalgwisin: { paper: mix(P.henGrey, P.paper, 0.3), ink: P.henBlack, motif: 'plain' },
  mujeongran: { motif: 'shell' },
  banban: { paper: P.batter, ink: mix(P.glaze, P.ink, 0.35), motif: 'plain', split: mix(P.henBrown, P.ink, 0.45) },
  alhalmeom: { paper: P.henBrown, ink: P.henWhite, motif: 'plain' },
  gyeryong: { paper: mix(P.ink, P.glaze, 0.35), ink: mix(P.ochre, P.dawn, 0.5), seal: mix(P.dawn, P.ochre, 0.3), sealCut: mix(P.ink, P.glaze, 0.35), motif: 'scroll' },
  gamasot: { paper: mix(P.henBlack, P.ashDark, 0.35), motif: 'plain' },
  huindak: { paper: P.white, ink: P.comb, motif: 'plain' },
  ogol: { motif: 'blade' },
  eomi: { paper: mix(P.dawn, P.paperLit, 0.35), ink: P.henRust, sealRound: true, motif: 'plain' },
};

export function dressOf(id: string): Dress {
  return DRESS[id] ?? PLAIN;
}
