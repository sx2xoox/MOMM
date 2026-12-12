/**
 * 판의 수치: 경마다 닭이 얼마나 세지는가, 낟알이 얼마나 차야 단계가 오르는가, 값은 얼마인가,
 * 끝난 판이 굴에 무엇을 남기는가. 밸런스를 만질 때는 이 파일부터 본다.
 */
import { hashString } from '@/core/rng';
import type { CardRank, CombatSpec, NodeKind, ObjectiveKind, RunMods } from '../types';

/** 이야기가 끝나는 경 */
export const LAST_ACT = 5;

/** 경마다 닭의 체력 배율 (초경 = 1) */
export const ACT_HP: readonly number[] = [1, 1.7, 2.7, 4.2, 6.4];
/** 끝없는 밤: 오경 뒤로 경마다 이만큼씩 더 곱한다 */
const ENDLESS_HP_STEP = 1.5;
/**
 * 경마다 닭이 주는 피해의 배율 (초경 = 1). 뒤 경일수록 가파르다: 살림을 갖춘 구성이 늦은 경을 그냥 걷지 않게.
 * (조율 전에는 경마다 +0.22 로 곧았다: 1 · 1.22 · 1.44 · 1.66 · 1.88. 조율 2차 1 · 1.4 · 2.1 · 3.3 · 4.4.
 * 조율 3차에서 삼경 · 사경 · 오경을 2.2 · 4 · 6 으로 올렸다: 10 · 30 · 70시간이 제 깊이와 +2 를 너무 쉽게 이겼다.
 * 오경 7 까지 올려 보았으나 130시간의 살림(체력 400 남짓)에는 거의 듣지 않고(깊이 15 이긴 몫 94% → 91%), 10시간의 구성(체력 130)을
 * 한두 번에 쓰러뜨렸다. 피해 배율은 살림이 얇은 쪽을 훨씬 세게 때린다. 깊은 판은 무리 수(ACT_BUDGET)와 마실 정예(RAID_HP)로 문다)
 */
export const ACT_DAMAGE: readonly number[] = [1, 1.4, 2.2, 4, 6];
const ENDLESS_DAMAGE_STEP = 2.2;
/** 경마다 닭이 빨라지는 몫 (조율 3차 0.02 → 0.035: 오경 ×1.14) */
const ACT_SPEED_STEP = 0.035;
const SPEED_CAP = 1.25;
/** 밤손님이 하나 늘 때마다: 무리의 예산 · 닭의 체력 · 우두머리의 체력 */
const CROWD_FLOCK = 0.4;
const CROWD_HP = 0.55;
const CROWD_BOSS = 0.7;
/**
 * 우두머리 체력에 더 곱하는 몫 (경마다. 끝없는 밤은 오경 값). 콘텐츠의 체력(bosses.md 의 수)은 그대로 두고 싸움 길이를 여기서 맞춘다.
 * 저울(tools/balance bosses)에서 공정한 구성이 정확히 겨눠 60–110초(첫닭 110–150초)에 잡게 잡았다.
 * 사경 · 오경은 2 에서 흰닭 · 오골 · 계룡이 130초를 넘고 첫닭이 170초를 넘었다.
 */
export const BOSS_HP: readonly number[] = [2, 2, 2, 1.6, 1.8];
/**
 * 길목의 닭 체력 배율 (경마다. 우두머리와 그 곁닭은 ACT_HP · BOSS_HP 를 따른다).
 * 콘텐츠의 체력(enemies.md 의 단계 기준)은 그대로 두고, 길목 하나의 길이를 여기서 맞춘다:
 * 그 경에 맞는 구성(저울의 공정한 구성)이 여느 섬멸 길목을 60–100초에 걷게. 밤손님이 경마다 크는 만큼 가파르다.
 */
export const CHICKEN_HP: readonly number[] = [4, 12, 38, 110, 480];
/**
 * 우는 닭(울음을 가진 닭. 정예는 빼고)의 경 체력 배율 상한. 울음 규칙(DESIGN.md 「울음」)을 지키는 곡선이다:
 * 그 경의 공정한 구성이 우는 닭 하나에 몰아 쏘면 울음이 다 차는 시간의 절반쯤에 잡혀 끊겨야 한다.
 * 그래서 무리를 쓸어 내는 힘을 따르는 CHICKEN_HP 가 아니라, 공정한 구성이 한 마리에 넣는 피해(저울로 잰 경마다의 몰아 쏘기)를 따른다.
 * 길목 · 깊이 걸음(질긴 살) · 인원 몫은 다른 닭과 같이 탄다(crowerHpMul). 깊이 자체의 몫(아래 DEPTH_*)은 타지 않는다.
 * 싸움의 배율이 이보다 낮으면(우두머리 싸움) 그 배율을 쓴다.
 */
export const CROWER_HP: readonly number[] = [1.6, 2.5, 5, 12, 24];
/**
 * 우두머리 싸움에서 닭 쪽 피해에 더 곱하는 몫 (경마다. 우두머리 · 그 곁닭 · 호위. 끝없는 밤은 오경 값).
 * 길어진 싸움이 물기도 하게: 사람 손이 이긴 싸움에서 체력을 30–70% 잃는 쪽으로 잡았다(처음에는 경마다 1.3).
 * 조율 2차에서 삼경부터 ACT_DAMAGE 를 올리면서 그만큼 덜었다(우두머리 싸움의 피해 ACT_DAMAGE × 이 값은 처음의 1.9 · 2.7 · 3.6 × 1.3 과 같게).
 * 조율 3차에서 사경은 그보다 20%, 오경은 3% 올렸다: 사람 손이 흰닭 · 오골에 체력을 10–14% 만 잃었다. 삼경 · 오경을 15–20% 올리면
 * 초심이 달걀귀신에, 사람이 계룡 · 첫닭에 다섯에 하나만 이겼다. 초경 · 이경은 그대로 둔다(처음 굴의 초심 손이 알할멈 · 가마솥에 이미 55% 넘게 잃는다).
 */
export const BOSS_DAMAGE: readonly number[] = [1.3, 1.3, 1.15, 1.05, 0.8];

/**
 * 깊이 자체의 몫 (조율 4차, 5차에 다듬음). 깊이(난이도 0–20) 하나마다 닭 · 우두머리가 조금씩 질겨지고 아파진다.
 * 걸음(gipi01–gipi20) 위에 곱하는 매끈한 곡선이다: 걸음은 규칙을 바꾸고, 이 곡선은 걸음 사이에서도 깊이가 물게 한다.
 * - 깊이 0 은 1 이다.
 * - 경마다 DEPTH_ACT_SHARE 만큼만 탄다. 초경 · 이경은 타지 않는다: 살림과 덜 자란 구성으로 싸우는 자리라, 몫을 고르게 얹으면
 *   깊은 판의 진 판이 초경으로 몰렸고(70시간 · 깊이 10 열여섯에 열하나), 이경에 0.3 만 주어도 130시간 · 깊이 17 의 진 판 절반이 이경이었다.
 *   이경까지는 판이 몫 없을 때와 똑같이 흐른다. 무는 몫은 판 안의 구성이 자란 삼경 · 사경 · 오경에 둔다.
 * - 체력은 걸음마다 ×1.08, 피해는 걸음마다 +4%(체력의 반쯤 순하게). 깊이 20 의 사경 · 오경은 길목 닭 체력 ×4.66 · 우두머리 ×5.65 · 피해 ×1.8.
 * - 덜 타는 것: 우두머리 울음을 끊는 데 드는 피해(crowCutDepth), 체력 수식어(affixHpMul: 곱하지 않고 더한다), 사냥 표적(제곱근)과
 *   마실 정예(타지 않는다: director.ts settleEliteDepth), 숨은 우두머리(제곱근: FightOrder.depthRoot).
 * - 잰 값과 까닭은 docs/plan/meta.md §1 「깊이 자체의 몫」.
 * - 싸움의 배율(hpMul · damageMul)에만 들어가고 RunMods 는 건드리지 않는다. 그래서 우는 닭의 상한(crowerHpMul)과
 *   우두머리 호위의 무리(director.ts)는 이 몫을 타지 않는다(울음 규칙: 깊은 판에서도 공정한 구성이 울음을 끊는다).
 * - 패 · 재주의 고정 수치(lv)도 이 몫을 따라 크지 않는다(baseHpMul 에 같이 곱한다). 따라 크면 늦은 경 피해의 60–78% 를 내는 패가
 *   몫을 거의 다 지웠다(깊이 15 에 닭 체력 ×3.25 를 얹어도 130시간의 사경 · 오경에서 진 판이 없었다).
 */
export const DEPTH_HP_STEP = 0.08;
export const DEPTH_BOSS_STEP = 0.08;
export const DEPTH_DAMAGE_STEP = 0.04;
/** 경마다 깊이 몫을 타는 몫 (초경 · 이경 · 삼경 · 사경 · 오경. 끝없는 밤은 오경 값) */
export const DEPTH_ACT_SHARE: readonly number[] = [0, 0, 0.6, 1, 1];
/**
 * 깊이가 걸리는 걸음 수 = 앞 몫 + 뒷 몫.
 * - 앞 몫 DEPTH_FRONT × (1 − e^(−깊이 / DEPTH_FRONT_FADE)): 깊이 1–5 의 걸음(대장 기질 · 이른 울음 · 떼거리 · 사냥철 · 두 겹 물림)은
 *   거의 물지 않아서 곡선이 먼저 문다. 깊이 2 에 5.6, 5 에 6.5 걸음이고 6.5 에서 멈춘다(6 · 7 · 10 의 걸음이 크게 물기 때문).
 *   (조율 4차의 FADE 1.5 는 깊이 2 에 4.8 걸음이었다. 10시간 · 깊이 2 가 창의 위끝 25% 에 붙어 앞을 당겼다)
 * - 뒷 몫 DEPTH_BACK × (깊이 − DEPTH_BACK_FROM): 깊이 10 부터 깊이마다 1.35 걸음. 살림이 70 → 200시간에 크게 자라는 만큼이다.
 *   우두머리 싸움은 DEPTH_BOSS_BACK 1.6 으로 더 가파르다: 울음 끊기가 깊이 몫을 덜어 낸 뒤(조율 5차) 200시간 · 깊이 20 이 47% 를 이겼다(창 3–40%).
 *   길목 닭의 뒷 몫은 올리지 않는다: 길목 닭을 깊이 20 에 ×5.65 이상으로 올리면 오래 돌리기 봇의 오경 섬멸이 560–600초로 한도(480초)를 넘었다.
 * 걸음 수는 깊이 10 에 6.5, 12 에 9.2, 15 에 13.25, 17 에 16, 20 에 20 (우두머리는 12 에 9.7, 15 에 14.5, 17 에 17.7, 20 에 22.5).
 */
export const DEPTH_FRONT = 6.5;
export const DEPTH_FRONT_FADE = 1;
export const DEPTH_BACK = 1.35;
export const DEPTH_BACK_FROM = 10;
/** 우두머리 싸움의 뒷 몫 (깊이 10 부터 깊이마다). 길목 닭의 DEPTH_BACK 보다 가파르다 */
export const DEPTH_BOSS_BACK = 1.6;
/** 깊이의 위끝 (깊이 20 너머는 없다. 끝없는 밤도 고른 깊이를 그대로 쓴다) */
const DEPTH_TOP = 20;

/** 그 경에서 깊이 몫이 걸리는 걸음 수: 깊이의 걸음 수(앞 몫 + 뒷 몫) × 경의 몫. boss 면 뒷 몫이 DEPTH_BOSS_BACK */
function depthSteps(depth: number, act: number, boss = false): number {
  const d = Math.max(0, Math.min(DEPTH_TOP, Math.floor(depth)));
  const a = Math.max(1, Math.min(LAST_ACT, Math.floor(act)));
  const back = boss ? DEPTH_BOSS_BACK : DEPTH_BACK;
  const steps = DEPTH_FRONT * (1 - Math.exp(-d / DEPTH_FRONT_FADE)) + back * Math.max(0, d - DEPTH_BACK_FROM);
  return steps * DEPTH_ACT_SHARE[a - 1];
}

/** 깊이 몫: 길목 닭의 체력 (우두머리 싸움이 아닌 싸움의 hpMul) */
export function depthHpMul(depth: number, act: number): number {
  return Math.pow(1 + DEPTH_HP_STEP, depthSteps(depth, act));
}

/** 깊이 몫: 우두머리 싸움의 체력 (우두머리 · 곁닭) */
export function depthBossHpMul(depth: number, act: number): number {
  return Math.pow(1 + DEPTH_BOSS_STEP, depthSteps(depth, act, true));
}

/**
 * 그 싸움의 주문서에 든 체력의 깊이 몫 (baseHpMul ÷ 깊이 0 의 기준 배율 flatBaseHp). 주문서가 기준 배율을 적지 않았으면(시험용 싸움터) 1.
 * 사냥 표적은 이 몫의 제곱근만, 마실 정예는 하나도 타지 않는다(director.ts settleEliteDepth).
 */
export function specDepthHp(spec: CombatSpec): number {
  if (spec.baseHpMul === undefined) return 1;
  const flat = flatBaseHp(spec.act, spec.kind === 'boss');
  return flat > 0 ? Math.max(1, spec.baseHpMul / flat) : 1;
}

/**
 * 우두머리 울음을 끊는 데 드는 피해(ctx.ts crow: 최대 체력 × cut)에서 덜어 낼 깊이 몫. 울음 창(초)은 깊이를 따라 늘지 않으니,
 * 덜지 않으면 깊이 몫이 끊기를 그만큼 어렵게 한다: 조율 4차에서 130시간 · 깊이 15 의 사경 우두머리 울음이 스물넷에 여섯만 끊겼고
 * (몫을 끄면 열에 아홉), 200시간 · 깊이 20 은 사경에서 서른넷에 다섯이었다. 우는 닭이 이 몫을 타지 않는 것과 같은 울음 규칙이다.
 */
export function crowCutDepth(spec: CombatSpec | null): number {
  return spec === null ? 1 : specDepthHp(spec);
}

/**
 * 체력 수식어(커다란 · 단단한)가 붙을 때 곱하는 값. 깊이 몫 D 를 탄 닭에서 수식어 체력 ×h 는 깊이 몫과 곱하지 않고 더한다:
 * 깊이 몫까지 D × h 가 아니라 D + (h − 1). 깊이 0 (D = 1) 이면 h 그대로다.
 * 곱하면 깊이 20 의 오경 섬멸에서 수식어 둘(불붙은 · 단단한)을 단 대장 홰불닭(48만)이 오래 돌리기 봇 앞에서 홀로 490초를 버텼다(한도 480초).
 * 그 닭만 잡는 상한이다: 수식어가 없는 닭은 깊이 몫을 그대로 타고, 수식어를 단 닭은 언제나 단 것보다 질기다.
 */
export function affixHpMul(hpMul: number, depth: number): number {
  return depth > 1 ? 1 + (hpMul - 1) / depth : hpMul;
}

/** 깊이 몫: 닭 · 우두머리가 주는 피해 */
export function depthDamageMul(depth: number, act: number): number {
  return 1 + DEPTH_DAMAGE_STEP * depthSteps(depth, act);
}

export function actHpMul(act: number): number {
  const a = Math.max(1, Math.floor(act));
  if (a <= LAST_ACT) return ACT_HP[a - 1];
  return ACT_HP[LAST_ACT - 1] * Math.pow(ENDLESS_HP_STEP, a - LAST_ACT);
}

export function actDamageMul(act: number): number {
  const a = Math.max(1, Math.floor(act));
  if (a <= LAST_ACT) return ACT_DAMAGE[a - 1];
  return ACT_DAMAGE[LAST_ACT - 1] + ENDLESS_DAMAGE_STEP * (a - LAST_ACT);
}

/** 우두머리 싸움의 피해 몫 (BOSS_DAMAGE) */
export function bossDamageMul(act: number): number {
  return BOSS_DAMAGE[Math.max(1, Math.min(LAST_ACT, Math.floor(act))) - 1];
}

export function actSpeedMul(act: number): number {
  return Math.min(SPEED_CAP, 1 + ACT_SPEED_STEP * (Math.max(1, Math.floor(act)) - 1));
}

/**
 * 무리 예산에 경마다 더하는 몫 (초경 = 0). 끝없는 밤은 오경 뒤로 경마다 9.
 * (조율 전에는 9 × (경 − 1) 로 곧았다. 조율 3차에서 사경 · 오경을 늘렸다: 오경 섬멸이 공정한 구성에 59초로 짧았고, 늦은 경이 물지 않았다)
 */
export const ACT_BUDGET: readonly number[] = [0, 9, 18, 29, 42];
const ENDLESS_BUDGET_STEP = 9;

/** 무리 하나의 위협 예산 */
export function flockBudget(act: number, nodeIndex: number, mods: RunMods, players: number): number {
  const a = Math.max(1, Math.floor(act));
  const step = a <= LAST_ACT ? ACT_BUDGET[a - 1] : ACT_BUDGET[LAST_ACT - 1] + ENDLESS_BUDGET_STEP * (a - LAST_ACT);
  const base = 10 + 3 * nodeIndex + step;
  return base * mods.spawnRate * (1 + CROWD_FLOCK * (Math.max(1, players) - 1));
}

/** 길목 닭의 경 배율. 끝없는 밤은 오경 뒤로 ENDLESS_HP_STEP 씩 */
export function chickenActHp(act: number): number {
  const a = Math.max(1, Math.floor(act));
  if (a <= LAST_ACT) return CHICKEN_HP[a - 1];
  return CHICKEN_HP[LAST_ACT - 1] * Math.pow(ENDLESS_HP_STEP, a - LAST_ACT);
}

/** 우는 닭의 경 배율 (CROWER_HP). 끝없는 밤은 오경 뒤로 ENDLESS_HP_STEP 씩 */
export function crowerActHp(act: number): number {
  const a = Math.max(1, Math.floor(act));
  if (a <= LAST_ACT) return CROWER_HP[a - 1];
  return CROWER_HP[LAST_ACT - 1] * Math.pow(ENDLESS_HP_STEP, a - LAST_ACT);
}

/**
 * 우는 닭의 체력 배율 상한: 경 × 길목 × 깊이·변덕 × 인원 (spawnEnemy 가 싸움의 배율과 견주어 낮은 쪽을 쓴다).
 * 깊이 몫(depthHpMul)은 타지 않는다: 그 몫은 싸움의 배율(hpMul)에만 들어가고, 이 상한은 RunMods 만 본다.
 */
export function crowerHpMul(act: number, nodeIndex: number, mods: RunMods, players: number): number {
  return crowerActHp(act) * (1 + 0.05 * nodeIndex) * mods.enemyHp * (1 + CROWD_HP * (Math.max(1, players) - 1));
}

/**
 * 그 경 싸움의 기본 체력 배율 (깊이 0 · 혼자 · 길목 번호 없이). 우두머리 싸움이면 ACT_HP · BOSS_HP, 아니면 CHICKEN_HP.
 */
export function actBaseHp(act: number, boss: boolean): number {
  return boss ? actHpMul(act) * bossActHp(act) : chickenActHp(act);
}

/**
 * 패 · 재주의 고정 수치(lv)가 기준으로 삼는 체력 배율 (CombatSpec.baseHpMul).
 * cards.md §1 의 셈은 닭 체력이 경마다 ACT_HP 만큼 자라고 고정 수치가 레벨(×1 → ×4.5)로 조금 뒤처져
 * 따라간다고 본다. 그 싸움 종류의 초경 기본 배율 × ACT_HP 이 그 기준이다. 그래서 ctx.hpMul ÷ 이것은
 * 깊이 · 변덕 · 인원 · 길목 몫과, 길목 닭 체력 곡선(CHICKEN_HP)이 ACT_HP 보다 가파른 몫을 함께 담는다:
 * 닭이 설계보다 질겨진 만큼 고정 수치도 같이 커져, 늦은 경에서도 패가 닭 체력에 묻히지 않는다.
 */
export function flatBaseHp(act: number, boss: boolean): number {
  return actBaseHp(1, boss) * actHpMul(act);
}

/** 그 경의 우두머리 몫 (BOSS_HP) */
export function bossActHp(act: number): number {
  const a = Math.max(1, Math.min(LAST_ACT, Math.floor(act)));
  return BOSS_HP[a - 1];
}

/** 닭의 체력 배율: 경 × 길목 × 깊이·변덕 × 인원 */
export function chickenHpMul(act: number, nodeIndex: number, mods: RunMods, players: number): number {
  return chickenActHp(act) * (1 + 0.05 * nodeIndex) * mods.enemyHp * (1 + CROWD_HP * (Math.max(1, players) - 1));
}

/** 우두머리의 체력 배율: 경 × 깊이·변덕 × 인원 (길목 번호는 타지 않는다) */
export function bossHpMul(act: number, mods: RunMods, players: number): number {
  return actHpMul(act) * bossActHp(act) * mods.bossHp * (1 + CROWD_BOSS * (Math.max(1, players) - 1));
}

export interface FightOrder {
  seed: string;
  /** 이 판에서 몇 번째 싸움인가 (0부터). 같은 길목에서 사건이 싸움을 또 불러도 씨앗이 겹치지 않게 */
  serial: number;
  biomeId: string;
  act: number;
  nodeIndex: number;
  nodeId: number;
  kind: CombatSpec['kind'];
  objective: ObjectiveKind;
  bossId?: string;
  /** 우두머리 둘(doubleBoss): 첫 우두머리 뒤에 잇달아 서는 우두머리 */
  bossNext?: string;
  eliteId?: string;
  mods: RunMods;
  players: number;
  /** 판 전체에서 지나온 길목 수 */
  depth: number;
  /** 고른 깊이(난이도 0–20). 깊이 몫(depthHpMul 등)을 정한다. 없으면 0 */
  difficulty?: number;
  /** 체력의 깊이 몫을 제곱근만 탄다 (숨은 우두머리: run.ts HIDDEN_BOSS) */
  depthRoot?: boolean;
}

/** 싸움 한 번의 주문서. 같은 주문이면 늘 같은 주문서가 나온다 */
export function combatSpec(o: FightOrder): CombatSpec {
  const boss = o.kind === 'boss';
  const deep = o.difficulty ?? 0;
  const fullHp = boss ? depthBossHpMul(deep, o.act) : depthHpMul(deep, o.act);
  const depthHp = o.depthRoot === true ? Math.sqrt(fullHp) : fullHp;
  const spec: CombatSpec = {
    seed: hashString(`${o.seed}/fight/${o.act}/${o.nodeId}/${o.serial}`),
    biomeId: o.biomeId,
    act: o.act,
    nodeIndex: o.nodeIndex,
    kind: o.kind,
    objective: o.objective,
    hpMul: (boss ? bossHpMul(o.act, o.mods, o.players) : chickenHpMul(o.act, o.nodeIndex, o.mods, o.players)) * depthHp,
    // 깊이 몫은 고정 수치가 따라가지 않는다 (DEPTH_HP_STEP 의 말)
    baseHpMul: flatBaseHp(o.act, boss) * depthHp,
    damageMul: actDamageMul(o.act) * (boss ? bossDamageMul(o.act) : 1) * depthDamageMul(deep, o.act),
    speedMul: actSpeedMul(o.act),
    budget: flockBudget(o.act, o.nodeIndex, o.mods, o.players),
    mods: o.mods,
    depth: o.depth,
  };
  if (o.bossId !== undefined) spec.bossId = o.bossId;
  if (o.eliteId !== undefined) spec.eliteId = o.eliteId;
  if (boss && o.bossNext !== undefined) spec.bossNext = o.bossNext;
  return spec;
}

// ── 낟알과 단계 ─────────────────────────────────────────────────────────────

/**
 * 단계 level 에서 level + 1 로 오르는 데 드는 낟알.
 * 처음 몇 단계는 금방 오르고(첫 싸움 안에 두 번), 그 뒤로는 한 단계에 4.4 씩 고르게 는다 —
 * 경이 깊어지며 닭이 불어나는 만큼만 따라가서, 경마다 여덟아홉 단계가 오른다.
 * 봇으로 잰 낟알(초경 끝까지 570, 오경 끝까지 6060)에 맞춰 초경 끝 11단계, 오경 끝 45단계가 되게 잡았다.
 * 여럿이면 닭이 느는 만큼(한 명에 +40%) 더 든다 — 무리가 커도 단계가 오르는 박자는 같다.
 */
export function xpToNext(level: number, players = 1): number {
  const l = Math.max(1, Math.floor(level));
  const solo = XP_FLOOR + XP_STEP * (l - 1) - XP_EARLY * Math.pow(XP_EASE, l - 1);
  return Math.max(1, Math.round(solo * (1 + CROWD_FLOCK * (Math.max(1, players) - 1))));
}
const XP_FLOOR = 46;
const XP_STEP = 4.4;
/** 처음 단계들을 싸게 해 주는 몫: 1단계에서 −36, 단계마다 3/4 로 준다 */
const XP_EARLY = 36;
const XP_EASE = 0.75;

// ── 엽전과 값 ───────────────────────────────────────────────────────────────

/** 길목을 넘기고 받는 엽전 (배율 적용 전) */
export function rewardCoins(kind: NodeKind, act: number): number {
  const a = Math.min(10, Math.max(1, act));
  switch (kind) {
    case 'fight':
      return 10 + 3 * a;
    case 'hunt':
      return 18 + 5 * a;
    case 'boss':
      return 40 + 10 * a;
    default:
      return 0;
  }
}

/**
 * 보상에서 아무것도 챙기지 않고 넘길 때 받는 엽전 (배율 적용 전). 장터의 가장 싼 패 값의 40% 쯤이라,
 * 쓸모없는 패를 억지로 쥐지 않을 까닭은 되지만 고르는 것보다 낫지는 않다.
 */
export function skipCoins(act: number): number {
  return Math.round(12 * priceMul(act));
}

/** 경이 깊을수록 엽전이 많이 돈다. 장터 값도 따라 오른다 */
export function priceMul(act: number): number {
  return 1 + 0.25 * (Math.min(10, Math.max(1, act)) - 1);
}

export const CARD_PRICE: Readonly<Record<CardRank, number>> = Object.freeze({ pi: 30, tti: 55, kkut: 95, gwang: 160 });
export const UPGRADE_PRICE = 70;
export const HEAL_PRICE = 25;
export const REMOVE_PRICE = 40;
export const REROLL_PRICE = 10;
/** 장터에서 다시 뽑을 때마다 값이 이만큼 곱해진다 */
export const REROLL_STEP = 1.5;
/** 장터 홍시가 채워 주는 체력 (최대 체력 대비) */
export const SHOP_HEAL = 0.4;
export const REST_HEAL = 0.35;
export const REST_HEAL_BOOSTED = 0.5;
export const BOSS_HEAL = 0.5;
/** 약탕기(특전 actHeal:n): 우두머리 뒤 회복 몫이 단계마다 이만큼 는다 */
export const ACT_HEAL_STEP = 0.15;
/** 곗돈(특전 interest:n): 장에 들 때 가진 엽전의 10% × n, 한 번에 15 × n 까지 */
export const INTEREST_RATE = 0.1;
export const INTEREST_CAP = 15;

export function price(base: number, act: number, discount: number, costly: boolean): number {
  const v = base * priceMul(act) * (1 - discount) * (costly ? 1.5 : 1);
  return Math.max(1, Math.round(v));
}

// ── 판이 굴에 남기는 것 ─────────────────────────────────────────────────────

/** 길목 하나를 넘길 때 쌓이는 깃털 */
export function nodeFeathers(act: number): number {
  return 2 + Math.min(10, Math.max(1, act));
}
export const START_FEATHERS = 6;
export const BOSS_FEATHERS = 22;
export const WIN_FEATHERS = 60;
/** 깊이 하나에 깃털 +12% */
export const DEPTH_FEATHERS = 0.12;

export interface Tally {
  /** 끝낸 길목 수. 하나도 없으면 나설 때의 깃털(START_FEATHERS)도 없다 */
  nodes?: number;
  /** 길목을 넘기며 쌓인 깃털 (nodeFeathers 의 합) */
  nodeFeathers: number;
  /** 사건·줍기로 얻은 깃털 */
  bonusFeathers: number;
  bossKills: number;
  won: boolean;
  /** 깊이 0..20 */
  depth: number;
  /** 켠 변덕의 bounty 합 */
  bounty: number;
}

export function feathersFor(t: Tally): number {
  const base = (t.nodes === 0 ? 0 : START_FEATHERS) + t.nodeFeathers + BOSS_FEATHERS * t.bossKills + (t.won ? WIN_FEATHERS : 0);
  const mul = (1 + DEPTH_FEATHERS * Math.max(0, t.depth)) * Math.max(0.1, 1 + t.bounty);
  return Math.max(0, Math.round(base * mul + t.bonusFeathers));
}

/** 황금알: 깊이 1 이상에서 경의 우두머리마다 하나, 이기면 둘. (처음 잡은 우두머리의 알은 굴이 따로 준다) */
export function eggsFor(depth: number, actBossKills: number, won: boolean, picked: number): number {
  return (depth >= 1 ? actBossKills : 0) + (won ? 2 : 0) + Math.max(0, Math.round(picked));
}

/** 밤눈 경험치: 4초에 1, 넘긴 경마다 40, 이기면 150 */
export function accountXpFor(seconds: number, actsCleared: number, won: boolean): number {
  return Math.round(Math.max(0, seconds) / 4) + 40 * Math.max(0, actsCleared) + (won ? 150 : 0);
}
