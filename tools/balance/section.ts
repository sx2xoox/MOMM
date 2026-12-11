/** 구역(section) 하나의 약속. cli.ts 가 이름으로 골라 돌린다 */
import type { Pool } from './pool';
import type { FlagRow } from './table';

export interface SectionCtx {
  /** --quick: 씨앗 하나, 눈썰미 0.5 만 */
  quick: boolean;
  /** 일을 나눠 돌리는 일꾼들 (일꾼 0 이면 이 자리에서 돈다) */
  pool: Pool;
  /** 진행 상황을 stderr 로 (표에는 들어가지 않는다) */
  log(line: string): void;
  /** 구역이 고를 수 있게 남겨 둔 좁히기 (smoke 시험: 연장 둘만) */
  only?: string[];
}

export interface SectionOut {
  md: string;
  flags: FlagRow[];
}

export interface Section {
  id: string;
  title: string;
  run(ctx: SectionCtx): Promise<SectionOut>;
}
