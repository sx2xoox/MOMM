/**
 * 첫 판의 안내 여섯 줄: 움직이기 · 겨누고 쏘기 · 회피 · 대장닭 표식 · 울음 게이지 · 패 고르기.
 * 저마다 제때(그 일이 처음 눈앞에 벌어질 때) 한 번씩만, 한 번에 하나만 뜬다. 해 보이면(움직였다, 쐈다, 피했다)
 * 조금 뒤 닫히고, 아니어도 몇 초 뒤 닫힌다. "알았다"로 닫거나 "그만 본다"로 전부 끌 수 있다.
 * 굴에는 settings.seenGuide 하나만 남는다: 첫 판이 끝나거나 여섯 줄을 다 보이면 true.
 */
import type { Player, RunPhase, WorldView } from '@/sim/types';
import { GUIDE_IDS, type GuideHint, type GuideId } from './state';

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
      text(id: GuideId): string;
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
    this.out.show({ id, text: this.out.text(id), index: n + 1, total: n >= 0 ? NUMBERED.length : 0 });
  }

  /** 지금 띄울 안내 (없으면 null) */
  private due(f: GuideFrame): GuideId | null {
    const has = (id: GuideId): boolean => this.shown.has(id);
    if (f.phase === 'levelup') return has('pick') ? null : 'pick';
    if (f.phase !== 'combat' || f.player === null) return null;
    const p = f.player;
    if (!has('move')) return f.fightTime > 0.6 ? 'move' : null;
    if (!has('shoot')) return f.fightTime > 2 ? 'shoot' : null;
    if (!has('crow') && this.near(f, p, 620, (e) => e.crow > 0.05)) return 'crow';
    if (!has('leader') && this.near(f, p, 480, (e) => e.leader && e.boss === null)) return 'leader';
    if (!has('dash') && (f.fightTime > 16 || this.bulletNear(f.world, p, 300))) return 'dash';
    return null;
  }

  private near(f: GuideFrame, p: Player, r: number, test: (e: WorldView['enemies'][number]) => boolean): boolean {
    const r2 = r * r;
    for (const e of f.world.enemies) {
      if (e.dead || e.spawnT > 0 || !test(e)) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      if (dx * dx + dy * dy <= r2) return true;
    }
    return false;
  }

  private bulletNear(w: WorldView, p: Player, r: number): boolean {
    const r2 = r * r;
    for (const b of w.projectiles) {
      if (b.team !== 1) continue;
      const dx = b.x - p.x;
      const dy = b.y - p.y;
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
