/**
 * 시연장의 손: 시뮬레이션이 낼 연출(FxEvent)을 대신 낸다.
 * 닭이 저절로 맞고 쓰러지고, 대장이 넘어가고, 울음닭이 울고, 밤손님이 맞고 구르고 줍는다.
 */
import type { Camera } from '@/render/camera';
import type { HudRun } from '@/render/hud/hud';
import { P } from '@/render/palette';
import { DT, type Enemy, type FxEvent, type ObjectiveKind } from '@/sim/types';
import type { DemoWorld } from './world';

export interface DirectorOptions {
  /** 켤 것: kills · leader · crow · player · pickups */
  only: ReadonlySet<string>;
  /** 초당 잡는 수 */
  killRate: number;
  objective: ObjectiveKind;
  /** 재는 중: 쓰러진 닭이 금세 돌아오고, 줍는 연출을 늘 낸다 */
  bench: boolean;
  /** 이 연출 하나를 되풀이한다 ('' 이면 하지 않는다) */
  fxKind: string;
  /** 되풀이 간격(초) */
  every: number;
  /** 거짓 새벽을 주소에서 정했는가 (정했으면 건드리지 않는다) */
  fixedDawn: boolean;
}

/** 시연용 난수 (장면이 매번 같게) */
let seed = 0x1234567;
export const rnd = (): number => {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return (seed >>> 0) / 4294967296;
};

const bodyColor = (e: Enemy): string => e.def.look.palette.body ?? P.henWhite;
const sizeOf = (e: Enemy): number => e.def.look.size / 30;

/** 장면을 굴리는 손: 시뮬레이션이 낼 연출을 대신 낸다 */
export class Director {
  readonly run: HudRun = { xp: 3, xpNext: 20, level: 3 };
  private down = new Map<number, number>();
  private killAcc = 0;
  private shotT = 0;
  private leaderT = 3.2;
  private promote: { at: number; flock: number; x: number; y: number } | null = null;
  private crowWas = new Map<number, number>();
  private crowCycle = new Map<number, number>();
  private muted = new Set<number>();
  private prevHurt = 0;
  private prevDash = 0;
  private healT = 9;
  private gems: number[] = [];
  private fxT = 0.4;
  private fxN = 0;
  kills = 0;

  constructor(
    private world: DemoWorld,
    private camera: Camera,
    private o: DirectorOptions,
  ) {
    const objective = o.objective;
    const p = world.players[0]!;
    p.coins = 37;
    p.shield = 18;
    world.combat.objective = objective;
    world.combat.goal = objective === 'hunt' ? 3 : objective === 'silence' ? 6 : 40;
    world.combat.count = objective === 'survive' ? 90 : 0;
  }

  private emit(kind: string, x: number, y: number, o?: Partial<FxEvent>): void {
    this.world.fx.push({ kind, x, y, ...o });
  }

  private seen(e: Enemy): boolean {
    return this.camera.sees(e.x, e.y, -30);
  }

  /** 화면 안의 아무 닭 */
  private pick(leader: boolean): Enemy | null {
    const es = this.world.enemies;
    for (let tries = 0; tries < 40; tries++) {
      const e = es[Math.floor(rnd() * es.length)];
      if (!e || e.dead || e.boss || e.leader !== leader || !this.seen(e)) continue;
      return e;
    }
    return null;
  }

  killOne(e: Enemy, big = false): void {
    const t = this.world.time;
    e.dead = true;
    this.down.set(e.id, t + (this.o.bench ? 0.5 : 1.6 + rnd() * 2.2));
    this.kills++;
    this.emit(big ? 'killBig' : 'kill', e.x, e.y, { s: sizeOf(e), c: bodyColor(e), id: e.id });
    if (this.o.only.has('pickups') || this.o.bench) this.gems.push(t + 0.35 + rnd() * 0.4);
    const cs = this.world.combat;
    if (cs.objective === 'purge') cs.count = Math.min(cs.goal, cs.count + 1);
  }

  /** 대장닭 하나를 지금 쓰러뜨린다 (갈무리 대본에서도 부른다) */
  leaderNow(): boolean {
    const e = this.pick(true);
    if (!e) return false;
    const t = this.world.time;
    this.emit('leaderDown', e.x, e.y, { n: 0, s: sizeOf(e), id: e.id });
    if (e.crow > 0.01 && !this.muted.has(e.id)) this.emit('crowCut', e.x, e.y, { id: e.id });
    this.killOne(e, true);
    e.leader = false;
    this.down.set(e.id, t + 5);
    this.promote = { at: t + 0.5, flock: e.flockId, x: e.x, y: e.y };
    return true;
  }

  tick(): void {
    const w = this.world;
    const t = w.time;
    const me = w.players[0]!;
    const cs = w.combat;
    const only = this.o.only;
    const killRate = this.o.killRate;

    // 맞은 번쩍임은 금세 꺼진다 (시뮬레이션이 하던 일)
    for (const e of w.enemies) if (e.flashT > 0) e.flashT = Math.max(0, e.flashT - DT * 9);

    // 쓰러진 닭이 돌아온다
    for (const [id, at] of this.down) {
      if (t < at) continue;
      this.down.delete(id);
      const e = w.getEnemy(id);
      if (!e) continue;
      e.dead = false;
      e.hp = e.maxHp;
      if (!this.o.bench) this.emit('spawnPoof', e.x, e.y, { s: sizeOf(e), id: e.id });
    }

    if (only.has('kills')) {
      // 쏘고 맞히기
      this.shotT -= DT;
      if (this.shotT <= 0) {
        this.shotT = 0.16;
        this.emit('muzzle', me.x, me.y, { a: me.aim, id: 0 });
        for (let k = 0; k < 2; k++) {
          const e = this.pick(false);
          if (!e) continue;
          const a = Math.atan2(e.y - me.y, e.x - me.x);
          const crit = rnd() < 0.14;
          this.emit(crit ? 'crit' : 'hit', e.x, e.y, { n: crit ? 38 + rnd() * 40 : 7 + rnd() * 14, a, id: e.id, c: bodyColor(e) });
          e.flashT = 1;
          e.hp = Math.max(1, e.hp - 4);
        }
      }
      this.killAcc += killRate * DT;
      while (this.killAcc >= 1) {
        this.killAcc -= 1;
        const e = this.pick(false);
        if (e) this.killOne(e, e.elite);
      }
    }

    if (only.has('leader')) {
      this.leaderT -= DT;
      if (this.leaderT <= 0) {
        this.leaderT = 6.5;
        this.leaderNow();
      }
    }
    if (this.promote && t >= this.promote.at) {
      // 같은 무리에서 가장 가까운 닭이 올라선다
      const pr = this.promote;
      this.promote = null;
      let best: Enemy | null = null;
      let bd = Infinity;
      for (const e of w.enemies) {
        if (e.dead || e.flockId !== pr.flock || e.leader) continue;
        const d = (e.x - pr.x) ** 2 + (e.y - pr.y) ** 2;
        if (d < bd) {
          bd = d;
          best = e;
        }
      }
      if (best) {
        best.leader = true;
        this.emit('promote', best.x, best.y, { s: sizeOf(best), id: best.id });
      }
    }

    // 울음: 시연 세계가 돌리는 울음 박자에 연출을 붙인다. 두 번에 한 번은 끊는다
    for (const e of w.enemies) {
      const raw = e.dead ? 0 : e.crow;
      const was = this.crowWas.get(e.id) ?? 0;
      if (raw <= 0 && was <= 0) continue;
      this.crowWas.set(e.id, raw);
      if (!only.has('crow')) continue;
      if (this.muted.has(e.id)) {
        if (raw <= 0) this.muted.delete(e.id);
        else {
          e.crow = 0;
          e.anim = 'walk';
        }
        continue;
      }
      if (raw > 0 && was <= 0) {
        this.crowCycle.set(e.id, (this.crowCycle.get(e.id) ?? 0) + 1);
        this.emit('crowCharge', e.x, e.y, { s: 210, id: e.id });
      } else if (raw <= 0 && was > 0.8) {
        this.emit('crowRelease', e.x, e.y, { s: 210, id: e.id });
        cs.dawn = Math.min(1, cs.dawn + 0.12);
      } else if (raw > 0.62 && (this.crowCycle.get(e.id) ?? 0) % 2 === 0) {
        this.emit('crowCut', e.x, e.y, { id: e.id });
        this.muted.add(e.id);
        e.crow = 0;
        if (cs.objective === 'silence') cs.count = Math.min(cs.goal, cs.count + 1);
      }
    }

    if (only.has('player')) {
      // 맞는다
      if (me.hurtT > 0.9 && this.prevHurt < 0.5) {
        const dmg = 8 + Math.floor(rnd() * 16);
        const a = rnd() * Math.PI * 2;
        if (me.shield > 0) {
          me.shield = Math.max(0, me.shield - dmg);
          if (me.shield <= 0) this.emit('shieldBreak', me.x, me.y, { id: 0 });
        } else {
          me.hp = Math.max(6, me.hp - dmg);
        }
        this.emit('hurt', me.x, me.y, { n: dmg, a, id: 0 });
        me.damageTaken += dmg;
      }
      this.prevHurt = me.hurtT;
      // 구른다
      if (me.dashT > 0 && this.prevDash <= 0) {
        this.emit('dash', me.x, me.y, { a: Math.atan2(me.vy, me.vx), id: 0 });
        me.dashCharges = Math.max(0, me.dashCharges - 1);
        me.dashRecharge = 0;
      } else if (me.dashT <= 0 && this.prevDash > 0) {
        this.emit('dashEnd', me.x, me.y, { id: 0 });
      }
      this.prevDash = me.dashT;
      if (me.dashCharges < me.dashMax) {
        me.dashRecharge += DT / 2.4;
        if (me.dashRecharge >= 1) {
          me.dashRecharge = 0;
          me.dashCharges++;
        }
      }
      // 회복
      this.healT -= DT;
      if (this.healT <= 0 || me.hp < 14) {
        this.healT = 11;
        const n = Math.min(me.maxHp - me.hp, 34);
        if (n > 0) {
          me.hp += n;
          this.emit('heal', me.x, me.y, { n, id: 0 });
        }
      }
      // 재주가 돌고 돈다
      for (const s of me.skills) {
        s.cd -= DT;
        if (s.cd <= -0.7) s.cd = s.maxCd;
      }
      me.activeCd -= DT;
      if (me.activeCd <= -1.5) me.activeCd = me.activeMaxCd;
      me.weapon.charge = me.weapon.defId === 'hwal' ? (t * 0.8) % 1 : 0;
    }

    // 낟알과 엽전
    while (this.gems.length > 0 && this.gems[0]! <= t) {
      this.gems.shift();
      const n = 1 + Math.floor(rnd() * 3);
      this.emit('pickupXp', me.x + (rnd() - 0.5) * 16, me.y + (rnd() - 0.5) * 12, { n, id: 0 });
      this.run.xp += n;
      if (rnd() < 0.3) {
        const c = 1 + Math.floor(rnd() * 4);
        me.coins += c;
        this.emit('pickupCoin', me.x, me.y, { n: c, id: 0 });
      }
      if (this.run.xp >= this.run.xpNext) {
        this.run.xp -= this.run.xpNext;
        this.run.xpNext = Math.round(this.run.xpNext * 1.2);
        this.run.level++;
        me.level = this.run.level;
        this.emit('levelUp', me.x, me.y, { n: this.run.level, id: 0 });
      }
    }

    // 목표
    if (cs.objective === 'survive') cs.count = Math.max(0, 90 - t);
    if (cs.objective === 'silence' && !this.o.fixedDawn) cs.dawn = Math.min(1, (t % 24) / 20);
    cs.progress = cs.objective === 'survive' ? Math.min(1, t / 90) : cs.goal > 0 ? cs.count / cs.goal : 0;

    if (this.o.fxKind) this.playground();
  }

  /** 연출 하나를 되풀이해서 낸다 */
  private playground(): void {
    this.fxT -= DT;
    if (this.fxT > 0) return;
    this.fxT = this.o.every;
    const fxKind = this.o.fxKind;
    const w = this.world;
    const me = w.players[0]!;
    const i = this.fxN++;
    const a = i * 2.1;
    const self = PLAYER_KINDS.has(fxKind);
    let x = me.x + (self ? 0 : Math.cos(a) * 190);
    let y = me.y + (self ? 0 : Math.sin(a) * 120);
    let id = self ? 0 : -1;
    let c: string | undefined = COLORED_KINDS.has(fxKind) ? HENS[i % HENS.length] : undefined;
    let s: number | undefined = SIZES[fxKind];
    if (ENEMY_KINDS.has(fxKind)) {
      const e = this.pick(fxKind === 'leaderDown' || fxKind === 'promote' || fxKind.startsWith('crow'));
      if (e) {
        x = e.x;
        y = e.y;
        id = e.id;
        c = bodyColor(e);
        s ??= sizeOf(e);
      }
    }
    this.emit(fxKind, x, y, { a, s, n: AMOUNTS[fxKind], id, c, str: fxKind === 'text' ? '흘렸다' : undefined });
    if (fxKind === 'leaderDown') this.emit('killBig', x, y, { s, id, c });
  }
}

const PLAYER_KINDS = new Set(['hurt', 'heal', 'shieldBreak', 'downed', 'revive', 'levelUp', 'dash', 'dashEnd', 'muzzle', 'pickupXp', 'pickupCoin', 'text', 'objective']);
const ENEMY_KINDS = new Set(['leaderDown', 'promote', 'crowCharge', 'crowRelease', 'crowCut']);
const HENS = [P.henWhite, P.henBrown, P.henBlack, P.henCream, P.henRust, P.chick, P.henGrey];
const COLORED_KINDS = new Set(['kill', 'killBig', 'hit', 'crit', 'feathers']);
const SIZES: Record<string, number> = { explode: 110, ring: 90, slash: 54, beam: 340, chain: 120, crowCharge: 210, crowRelease: 210, bossIntro: 3.6, bossDeath: 3.6, propBreak: 1.2, flash: 0.5, shake: 0.6 };
const AMOUNTS: Record<string, number> = { hit: 14, crit: 62, hurt: 18, heal: 24, pickupXp: 2, pickupCoin: 3, levelUp: 4, feathers: 10, shell: 8, ember: 10, spark: 10, snow: 14, leaf: 10, ink: 6, bossPhase: 1 };
