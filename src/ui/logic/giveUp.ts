/**
 * 밤을 접을 때 묻는 말의 셈. 끝 우두머리를 넘겨 숨은 우두머리(어미) 길목에 섰으면 이미 이긴 판이라
 * "여기서 날이 밝는다"는 틀린 말이 된다 (판 진행 층의 Run.abandon 과 같은 조건).
 */
import { HIDDEN_BOSS } from '@/sim/run';
import type { MapNode, RunMode } from '@/sim/types';

/** 지금 접어도 이긴 판으로 끝나는가: 끝없는 밤이 아니고, 숨은 우두머리 길목이 붙었다 */
export function giveUpKeepsWin(mode: RunMode | undefined, nodes: ReadonlyArray<Pick<MapNode, 'bossId'>> | undefined): boolean {
  return mode !== undefined && mode !== 'endless' && (nodes ?? []).some((n) => n.bossId === HIDDEN_BOSS);
}
