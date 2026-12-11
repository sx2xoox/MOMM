/**
 * 첫 판의 길잡이 여섯 줄: 움직이기 · 겨누고 쏘기 · 회피 · 대장닭 표식 · 울음 · 패 고르기 (docs/plan/story.md 5.5).
 * 저마다 제때(그 일이 처음 눈앞에 벌어질 때) 한 번씩만, 한 번에 하나만 뜬다. 해 보이면(움직였다, 쐈다, 피했다)
 * 조금 뒤 닫히고, 아니어도 몇 초 뒤 닫힌다. "알았다"로 닫거나 "그만 본다"로 전부 끌 수 있다.
 * 굴에는 settings.seenGuide 하나만 남는다: 첫 판이 끝나거나 여섯 줄을 다 보이면 true.
 *
 * 줄은 이야기꾼의 글 그대로이고 글쇠 이름이 없다. 누를 글쇠의 그림은 화면(안내 띠)이 기기에 맞춰 붙인다.
 *
 * 뜨는 때 (5.5 의 표):
 *  move    첫 길목에 들어서고 1초 뒤
 *  shoot   닭이 처음 보일 때
 *  dash    닭의 탄이나 돌진 전조가 처음 가까워질 때
 *  leader  대장닭 표식이 처음 화면에 들어올 때
 *  crow    닭이 처음 울음을 모으기 시작할 때
 *  pick    패 고르기가 처음 열릴 때
 */
import { t } from '@/i18n/ko';
import type { Enemy, Player, RunPhase, WorldView } from '@/sim/types';
import { GUIDE_IDS, type GuideHint, type GuideId } from './state';

/** 길잡이 한 줄 (지금 말로) */
export function guideLine(id: GuideId): string {
  return t(`core.guide.line.${id}`);
}

/** 안내 하나가 떠 있는 가장 긴 시간(초) · 해 보인 뒤에도 남아 있는 시간 · 적어도 떠 있는 시간 */
const SHOW_MAX = 7;
const AFTER_DONE = 1.2;
const SHOW_MIN = 2.2;
/** 안내 사이의 쉼(초) */
const GAP = 1.5;
/**
 * 번호를 다는 안내: 손에 익힐 셋은 늘 이 차례로 뜬다. 대장닭 · 울음 · 패 고르기는 그 일이 눈앞에 벌어질 때 뜨므로
 * 차례가 없다 (번호를 달면 4/6 다음에 3/6 이 오고, 끝 번호는 끝내 안 뜨기도 한다)
 */
const NUMBERED: readonly GuideId[] = ['move', 'shoot', 'dash'];
/** 움직이기 안내는 싸움이 열리고 이만큼 뒤에 뜬다(초) */
const MOVE_AFTER = 1;
/**
 * "화면에 보인다"로 치는 칸: 밤손님을 가운데 둔 가로 ±SIGHT_X, 세로 ±SIGHT_Y (월드 단위).
 * 카메라는 세로로 720, 가로로 600(세워 든 전화기)..1600 단위를 보이므로, 이 칸 안은 어느 기기에서든 화면 안이다.
 */
const SIGHT_X = 300;
const SIGHT_Y = 300;
/** 닭의 탄이 이만큼 가까우면 회피 안내 */
const BULLET_NEAR = 300;
/** 돌진을 모으는 닭이 이만큼 가까우면 회피 안내 (돌진은 멀리서도 닿는다) */
const CHARGE_NEAR = 440;

export interface GuideFrame {
  phase: RunPhase;
  /** 이번 싸움에서 흐른 시간(초) */
  fightTime: number;
  world: WorldView;
  player: Player | null;
  /** 지금 무엇인가에 가려 있다 (멈춤, 우두머리 등장) */
  covered: boolean;
  /** 싸움이 밤손님의 첫 몸짓을 기다리며 서 있다: 움직이기 안내를 닫지 않고, 다음 안내도 띄우지 않는다 */
  waiting?: boolean;
}

export class Guide {
  private readonly shown = new Set<GuideId>();
  private current: { id: GuideId; t: number; doneAt: number } | null = null;
  private gap = 0;
  private startX = 0;
  private startY = 0;
  private shots = 0;
  private finished = false;

  constructor(
    private active: boolean,
    private readonly out: {
      show(h: GuideHint | null): void;
      /** 다 보였거나 그만 보기로 했다: 굴에 남긴다 */
      done(): void;
    },
  ) {}

  get enabled(): boolean {
    return this.active && !this.finished;
  }

  /** 싸움이 새로 열렸다: 움직인 거리를 새로 잰다 */
  fightStarted(p: Player | null): void {
    if (p) {
      this.startX = p.x;
      this.startY = p.y;
      this.shots = p.weapon.shots;
    }
  }

  /** 자주 부른다 (초당 10번 남짓). dt = 지난 부름 뒤 흐른 시간(초) */
  update(f: GuideFrame, dt: number): void {
    if (!this.enabled) return;
    const cur = this.current;
    if (cur) {
      // 고르기 안내는 고르기 동안만, 나머지는 싸움 동안만 보인다
      const fits = cur.id === 'pick' ? f.phase === 'levelup' : f.phase === 'combat';
      if (!fits && cur.id === 'pick') {
        this.close();
        return;
      }
      if (!fits || f.covered) {
        this.out.show(null);
        return;
      }
      if (f.waiting && cur.id === 'move') {
        this.publish(cur.id);
        return;
      }
      cur.t += dt;
      if (cur.doneAt < 0 && this.didIt(cur.id, f)) cur.doneAt = Math.max(cur.t, SHOW_MIN - AFTER_DONE);
      if (cur.t >= SHOW_MAX || (cur.doneAt >= 0 && cur.t >= cur.doneAt + AFTER_DONE)) this.close();
      else this.publish(cur.id);
      return;
    }
    if (this.gap > 0) {
      this.gap -= dt;
      return;
    }
    if (f.covered || (f.waiting && this.shown.has('move'))) return;
    const next = this.due(f);
    if (next) {
      this.shown.add(next);
      this.current = { id: next, t: 0, doneAt: -1 };
      this.publish(next);
    }
  }

  /** "알았다" (all = false) 또는 "그만 본다" (all = true) */
  dismiss(all = false): void {
    if (all) {
      this.finish();
      return;
    }
    this.close();
  }

  /** 판이 끝났다: 첫 판은 여기까지 */
  runEnded(): void {
    if (this.enabled && this.shown.size > 0) this.finish();
    this.out.show(null);
  }

  private close(): void {
    this.current = null;
    this.gap = GAP;
    this.out.show(null);
    if (this.shown.size >= GUIDE_IDS.length) this.finish();
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    this.current = null;
    this.out.show(null);
    this.out.done();
  }

  private publish(id: GuideId): void {
    const n = NUMBERED.indexOf(id);
    this.out.show({ id, text: guideLine(id), index: n + 1, total: n >= 0 ? NUMBERED.length : 0 });
  }

  /** 지금 띄울 안내 (없으면 null). 손에 익힐 셋은 움직이기 → 쏘기 → 회피 차례를 지킨다 */
  private due(f: GuideFrame): GuideId | null {
    const has = (id: GuideId): boolean => this.shown.has(id);
    if (f.phase === 'levelup') return has('pick') ? null : 'pick';
    if (f.phase !== 'combat' || f.player === null) return null;
    const p = f.player;
    if (!has('move')) return f.fightTime >= MOVE_AFTER ? 'move' : null;
    if (!has('shoot')) return this.seen(f, p, () => true) ? 'shoot' : null;
    if (!has('crow') && this.seen(f, p, (e) => e.crow > 0.02)) return 'crow';
    if (!has('leader') && this.seen(f, p, (e) => e.leader && e.boss === null)) return 'leader';
    if (!has('dash') && (this.bulletNear(f.world, p) || this.chargeNear(f.world, p))) return 'dash';
    return null;
  }

  /** test 에 맞는 닭이 화면 안에 있는가 (등장 연출이 끝난 닭만) */
  private seen(f: GuideFrame, p: Player, test: (e: Enemy) => boolean): boolean {
    for (const e of f.world.enemies) {
      if (e.dead || e.spawnT > 0 || !test(e)) continue;
      if (Math.abs(e.x - p.x) <= SIGHT_X && Math.abs(e.y - p.y) <= SIGHT_Y) return true;
    }
    return false;
  }

  private bulletNear(w: WorldView, p: Player): boolean {
    const r2 = BULLET_NEAR * BULLET_NEAR;
    for (const b of w.projectiles) {
      if (b.team !== 1 || b.dead) continue;
      const dx = b.x - p.x;
      const dy = b.y - p.y;
      if (dx * dx + dy * dy <= r2) return true;
    }
    return false;
  }

  /** 돌진을 모으는(전조 중인) 닭이 가까운가. 우두머리의 전조도 친다(우두머리의 돌진은 패턴 안에 있다) */
  private chargeNear(w: WorldView, p: Player): boolean {
    const r2 = CHARGE_NEAR * CHARGE_NEAR;
    for (const e of w.enemies) {
      if (e.dead || e.anim !== 'windup') continue;
      if (e.boss === null && !e.def.attacks?.some((a) => a.kind === 'charge')) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      if (dx * dx + dy * dy <= r2) return true;
    }
    return false;
  }

  /** 안내한 것을 해 보였는가 */
  private didIt(id: GuideId, f: GuideFrame): boolean {
    const p = f.player;
    if (!p) return false;
    switch (id) {
      case 'move':
        return Math.hypot(p.x - this.startX, p.y - this.startY) > 140;
      case 'shoot':
        return p.weapon.shots > this.shots + 3;
      case 'dash':
        return p.dashT > 0;
      default:
        return false;
    }
  }
}
