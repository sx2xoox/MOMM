/**
 * 밤손님·연장·소품·아군 장이 함께 쓰는 것.
 * guestAt 은 렌더러(src/render/layers/entities.ts 의 drawCreature)와 같은 순서·같은 변환으로 그린다 —
 * 여기서 손에 연장이 붙어 보이면 판 안에서도 붙는다.
 */
import type { CreaturePose } from '@/render/look';
import type { CreatureRig, HeldRig } from '@/render/rigs/api';
import { kit } from '@/render/rigs/kit';
import type { Stage } from './lib';

export const GUESTS: readonly { id: string; name: string }[] = [
  { id: 'jokjebi', name: '족제비' },
  { id: 'yeou', name: '여우' },
  { id: 'bueongi', name: '부엉이' },
  { id: 'sak', name: '삵' },
  { id: 'dokkaebi', name: '도깨비' },
  { id: 'neoguri', name: '너구리' },
  { id: 'dukkeobi', name: '두꺼비' },
  { id: 'horangi', name: '호랑이' },
];

export const TOOLS: readonly { id: string; name: string; charge?: boolean }[] = [
  { id: 'saechong', name: '새총' },
  { id: 'hwal', name: '활', charge: true },
  { id: 'ttakchong', name: '딱총' },
  { id: 'hwaseung', name: '화승총' },
  { id: 'buchae', name: '부채' },
  { id: 'bangul', name: '방울' },
  { id: 'yeopjeon', name: '엽전 꾸러미' },
  { id: 'solip', name: '솔잎 다발' },
  { id: 'dokkaebibul', name: '도깨비불 등' },
  { id: 'buk', name: '북' },
  { id: 'meokmul', name: '먹물통' },
  { id: 'godeureum', name: '고드름' },
  { id: 'banditbul', name: '반딧불 호롱' },
  { id: 'horibyeong', name: '호리병' },
  { id: 'dambaetdae', name: '담뱃대' },
  { id: 'busitdol', name: '부싯돌' },
  { id: 'tteokme', name: '떡메' },
  { id: 'nat', name: '낫' },
  { id: 'geomungo', name: '거문고' },
  { id: 'dadeumi', name: '다듬이 방망이' },
  { id: 'malttuk', name: '말뚝' },
  { id: 'kkwaenggwari', name: '꽹과리' },
  { id: 'yeouguseul', name: '여우구슬' },
  { id: 'deungjan', name: '등잔' },
];

/** 부딪히는 크기는 docs/plan/enemies.md 11장의 표를 따른다(발자리 견줌용) */
export const PROPS: readonly { id: string; name: string; breaks?: boolean; r?: number; rect?: readonly [number, number] }[] = [
  { id: 'jangdok', name: '장독', breaks: true, r: 18 },
  { id: 'jipdeomi', name: '짚더미', breaks: true, r: 24 },
  { id: 'ultari', name: '울타리 기둥', r: 9 },
  { id: 'moitong', name: '모이통', breaks: true, rect: [56, 24] },
  { id: 'sure', name: '수레', rect: [96, 54] },
  { id: 'bawi', name: '바위', r: 34 },
  { id: 'geuruteogi', name: '그루터기', r: 22 },
  { id: 'pojangmacha', name: '포장마차', rect: [150, 84] },
  { id: 'deungrong', name: '등롱', r: 8 },
  { id: 'gireumtong', name: '기름통', breaks: true, r: 16 },
  { id: 'dungji', name: '둥지', breaks: true, r: 30 },
  { id: 'aldeomi', name: '알 더미', breaks: true, r: 26 },
  { id: 'seoksun', name: '석순', r: 20 },
  { id: 'jajak', name: '자작나무', r: 14 },
  { id: 'ppuri', name: '큰 뿌리', rect: [130, 40] },
  { id: 'hwaro', name: '화로', r: 18 },
  { id: 'jangseungdol', name: '돌장승', r: 22 },
  { id: 'sotdae', name: '솟대', r: 7 },
  { id: 'hwaetdae', name: '횃대', breaks: true, rect: [90, 14] },
];

export const ALLIES: readonly { id: string; name: string }[] = [
  { id: 'heosuabi', name: '허수아비' },
  { id: 'jangseung', name: '장승' },
  { id: 'wisp', name: '도깨비불' },
  { id: 'geurimja', name: '그림자 분신' },
  { id: 'paengi', name: '팽이' },
  { id: 'saekki', name: '새끼 족제비' },
  { id: 'banditbul', name: '반딧불 떼' },
  { id: 'dukkeobi_saekki', name: '새끼 두꺼비' },
  { id: 'gulleongsoe', name: '굴렁쇠' },
  { id: 'chumkkun', name: '춤꾼' },
  { id: 'yeon', name: '연' },
  { id: 'dongchae', name: '동채' },
  { id: 'sajatal', name: '사자탈' },
];

export function poseAt(t: number, over: Partial<CreaturePose> = {}): CreaturePose {
  const aim = over.aim ?? 0;
  return { t, move: 0, aim, facing: Math.cos(aim) >= 0 ? 1 : -1, dash: 0, hurt: 0, downed: false, recoil: 0, ...over };
}

/** (x, y) 에 발을 두고 밤손님과 손에 든 연장을 그린다 */
export function guestAt(g: CanvasRenderingContext2D, rig: CreatureRig, held: HeldRig | null | undefined, x: number, y: number, pose: CreaturePose, zoom = 1, charge = 0): void {
  const f = pose.facing;
  const drawHeld = (): void => {
    if (!held || pose.downed) return;
    const c = Math.cos(pose.aim);
    const sn = Math.sin(pose.aim);
    const flip = c < 0 ? -1 : 1;
    g.save();
    g.translate(x + rig.hand.x * f * zoom, y + rig.hand.y * zoom);
    g.transform(c * zoom, sn * zoom, -sn * zoom * flip, c * zoom * flip, 0, 0);
    held.draw(g, kit, pose.t, pose.recoil, charge);
    g.restore();
  };
  const behind = Math.sin(pose.aim) < -0.35;
  if (behind) drawHeld();
  g.save();
  g.translate(x, y);
  g.scale(zoom * f, zoom);
  rig.draw(g, pose, kit);
  g.restore();
  if (!behind) drawHeld();
}

/** 되풀이되는 한 번짜리 값: period 마다 1 에서 0 으로 length 초 동안 떨어진다 */
export function pulse(t: number, period: number, length: number): number {
  const u = (t % period) / length;
  return u >= 1 ? 0 : 1 - u;
}

/**
 * 그리기를 아낀다: 같은 시각(멈춤, ?t=)은 다시 그리지 않고, 화면 밖에 있는 장은 건너뛴다.
 * 벡터 그림을 매 프레임 수백 장 그리는 장들이 한 쪽에 모이면 미리보기 전체가 굼떠지기 때문이다.
 */
export function lazy(stage: Stage, paint: (t: number) => void): (t: number) => void {
  let last = Number.NaN;
  let painted = false;
  return (t) => {
    if (t === last) return;
    if (painted) {
      const r = stage.canvas.getBoundingClientRect();
      if (r.bottom < -120 || r.top > window.innerHeight + 120) return;
    }
    last = t;
    painted = true;
    paint(t);
  };
}
