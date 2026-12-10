/**
 * 연출과 HUD 시연장. http://localhost:5202/tools/render-demo/fx.html
 *
 * 닭이 저절로 맞고 쓰러지고, 대장이 넘어가고, 울음닭이 울고, 밤손님이 맞는다 — 연출을 실제 장면 위에서 본다.
 *
 * 주소 뒤에 붙이는 값:
 *  ground= seed= chickens= bullets= players=(1..4, 동료 표를 보려면 2 이상)   장면 (render-demo 와 같다)
 *  kills=<초당 잡는 수>   only=kills,leader,crow,player,pickups 가운데 켤 것만 (기본은 전부, none 이면 아무것도)
 *  fx=<연출 이름>   그 연출 하나를 되풀이해서 본다 (아래 목록을 눌러도 된다). every=<초>
 *  objective=purge|survive|silence|hunt|boss   uiscale=0.85..1.3   timer=1   hud=0   ui=0
 *  bossslot=1 (boss=1 과 함께)   우두머리 체력바가 들어갈 자리를 점선으로 본다
 *  reduce=1 번쩍임 줄이기 · numbers=0 피해 숫자 끄기 · shake=0..1
 *  bench=1   연출이 몰리는 프레임을 잰다 (2초 동안 200마리)
 *  manual=1  스스로 돌지 않는다. 콘솔에서 __advance(프레임 수) 로 넘긴다 (갈무리용)
 */
import '@/styles/fonts.css';
import { createFx, fxKinds } from '@/render/fx/index';
import { groundNames } from '@/render/ground/index';
import { createHud, type HudRun } from '@/render/hud/hud';
import { icons } from '@/render/icons/index';
import { P } from '@/render/palette';
import { createRenderer, type RenderSettings, type RigSet } from '@/render/renderer';
import type { AllyRig, BossOverlayRig, CreatureRig, HeldRig, PropRig, SpriteBank } from '@/render/rigs/api';
import { drawChicken } from '@/render/rigs/chicken';
import { kit } from '@/render/rigs/kit';
import { Characters, Skills, Weapons } from '@/sim/registry';
import { CORE_FX, DT, type CharacterDef, type Enemy, type FxEvent, type ObjectiveKind, type SkillDef, type WeaponDef } from '@/sim/types';
import { createLocalBank, stubBullet } from './stubs';
import { DemoWorld, type DemoConfig } from './world';

type BankFactory = (ratio: number, opts?: { boldBullets?: boolean }) => SpriteBank;
const bakeMods = import.meta.glob<{ createSpriteBank?: BankFactory }>('/src/render/bake.ts');
const bulletMods = import.meta.glob<{ drawBullet?: typeof stubBullet }>('/src/render/bullets.ts');
interface RigIndex {
  creatureRigs: Record<string, CreatureRig>;
  heldRigs: Record<string, HeldRig>;
  propRigs: Record<string, PropRig>;
  allyRigs: Record<string, AllyRig>;
  bossOverlays: Record<string, BossOverlayRig>;
}
const rigMods = import.meta.glob<Partial<RigIndex>>('/src/render/rigs/index.ts');
const contentMods = import.meta.glob('/src/content/index.ts');

async function optional<T>(mods: Record<string, () => Promise<T>>): Promise<T | null> {
  const load = Object.values(mods)[0];
  if (!load) return null;
  try {
    return await load();
  } catch (err) {
    console.warn('[fx-demo] 읽지 못한 파일이 있다. 임시 그림으로 대신한다.', err);
    return null;
  }
}

const q = new URLSearchParams(location.search);
const num = (key: string, fallback: number): number => {
  const v = q.get(key);
  if (v === null || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

const grounds = groundNames();
const ground = grounds.includes(q.get('ground') ?? '') ? q.get('ground')! : 'yard';
const cfg: DemoConfig = {
  ground,
  seed: num('seed', 7),
  w: num('w', 2200),
  h: num('h', 1500),
  scene: q.get('scene') === 'crowd' ? 'crowd' : 'fight',
  chickens: num('chickens', 150),
  bullets: num('bullets', 50),
  zones: num('zones', 0),
  pickups: num('pickups', 30),
  props: num('props', 8),
  players: num('players', 1),
  boss: q.get('boss') ?? '0',
  dawn: num('dawn', 0),
  shape: 'mix',
  zteam: 'mix',
  zphase: 'cycle',
  realEnemies: false,
  biome: '',
  atX: 0,
  atY: 0,
};

const settings: RenderSettings = {
  shake: num('shake', 1),
  reduceFlash: q.get('reduce') === '1',
  boldBullets: false,
  damageNumbers: q.get('numbers') !== '0',
};

const onlyRaw = q.get('only');
const fxKind = q.get('fx') ?? '';
const bench = q.get('bench') === '1';
const manual = q.get('manual') === '1';
const only = new Set((onlyRaw ?? (fxKind ? 'none' : 'kills,leader,crow,player,pickups')).split(','));
const killRate = num('kills', 6);
const OBJECTIVES: readonly ObjectiveKind[] = ['purge', 'survive', 'silence', 'hunt', 'boss'];
const objective = OBJECTIVES.includes(q.get('objective') as ObjectiveKind) ? (q.get('objective') as ObjectiveKind) : 'purge';

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const readout = document.getElementById('readout') as HTMLPreElement;
const nav = document.getElementById('kinds') as HTMLElement;
if (q.get('ui') === '0') {
  readout.style.display = 'none';
  nav.style.display = 'none';
}

/** 시연용 난수 (장면이 매번 같게) */
let seed = 0x1234567;
const rnd = (): number => {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return (seed >>> 0) / 4294967296;
};

const bodyColor = (e: Enemy): string => e.def.look.palette.body ?? P.henWhite;
const sizeOf = (e: Enemy): number => e.def.look.size / 30;

/** 장면을 굴리는 손: 시뮬레이션이 낼 연출을 대신 낸다 */
class Director {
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

  constructor(private world: DemoWorld) {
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
    return renderer.camera.sees(e.x, e.y, -30);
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
    this.down.set(e.id, t + (bench ? 0.5 : 1.6 + rnd() * 2.2));
    this.kills++;
    this.emit(big ? 'killBig' : 'kill', e.x, e.y, { s: sizeOf(e), c: bodyColor(e), id: e.id });
    if (only.has('pickups') || bench) this.gems.push(t + 0.35 + rnd() * 0.4);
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
      if (!bench) this.emit('spawnPoof', e.x, e.y, { s: sizeOf(e), id: e.id });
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
    if (cs.objective === 'silence' && !q.has('dawn')) cs.dawn = Math.min(1, (t % 24) / 20);
    cs.progress = cs.objective === 'survive' ? Math.min(1, t / 90) : cs.goal > 0 ? cs.count / cs.goal : 0;

    if (fxKind) this.playground();
  }

  /** 연출 하나를 되풀이해서 낸다 */
  private playground(): void {
    this.fxT -= DT;
    if (this.fxT > 0) return;
    this.fxT = num('every', 1.5);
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

let renderer: ReturnType<typeof createRenderer>;

async function main(): Promise<void> {
  const bake = await optional(bakeMods);
  const bullets = await optional(bulletMods);
  const rigIndex = await optional(rigMods);
  await optional(contentMods);

  const rigs: RigSet = {
    creatures: rigIndex?.creatureRigs ?? {},
    held: rigIndex?.heldRigs ?? {},
    props: rigIndex?.propRigs ?? {},
    allies: rigIndex?.allyRigs ?? {},
    bossOverlays: rigIndex?.bossOverlays ?? {},
    drawChicken,
  };
  const makeBank = (ratio: number): SpriteBank =>
    bake?.createSpriteBank ? bake.createSpriteBank(ratio) : createLocalBank(ratio, drawChicken, bullets?.drawBullet ?? stubBullet);

  // HUD 가 쓰는 글꼴을 미리 받아 둔다 (첫 프레임부터 제 글씨로 보이게)
  await Promise.all(
    ["600 16px 'Cheotdak UI'", "700 16px 'Cheotdak Read'", "900 16px 'Cheotdak Display'"].map((f) => document.fonts.load(f, '0섬').catch(() => [])),
  );

  renderer = createRenderer(canvas, { bank: createLocalBank(1, drawChicken, stubBullet), rigs, kit, settings: () => settings });
  let bankScale = renderer.pixelScale;
  renderer.setBank(makeBank(bankScale));
  window.addEventListener('resize', () => {
    renderer.resize();
    if (Math.abs(renderer.pixelScale - bankScale) > 1e-6) {
      bankScale = renderer.pixelScale;
      renderer.setBank(makeBank(bankScale));
    }
  });

  const world = new DemoWorld(cfg);
  const me = world.players[0]!;

  // HUD 칸에 올릴 연장·재주: 실제 콘텐츠가 있으면 그것을, 없으면 도안만 빌려 시연용으로 채운다
  const motifs = icons.motifs();
  const motifAt = (i: number): string => motifs[(i * 7 + 3) % Math.max(1, motifs.length)] ?? 'question';
  if (!Weapons.has(me.weapon.defId)) Weapons.define({ id: me.weapon.defId, icon: { motif: motifAt(0) } } as unknown as WeaponDef);
  const skillIds = Skills.ids().slice(0, 3);
  for (let i = skillIds.length; i < 3; i++) {
    const id = `demo.skill${i}`;
    Skills.define({ id, icon: { motif: motifAt(i + 1) } } as unknown as SkillDef);
    skillIds.push(id);
  }
  if (!Characters.has(me.charId)) Characters.define({ id: me.charId, active: { icon: { motif: motifAt(5) } } } as unknown as CharacterDef);
  me.weapon.level = 3;
  me.skills.push(
    { defId: skillIds[0]!, level: 4, awakened: false, cd: 1.2, maxCd: 3.4 },
    { defId: skillIds[1]!, level: 2, awakened: true, cd: 4.5, maxCd: 7 },
    { defId: skillIds[2]!, level: 1, awakened: false, cd: 0.4, maxCd: 12 },
  );
  me.activeCd = 5;

  const fx = createFx(renderer, { settings: () => settings, uiScale: () => num('uiscale', 1) });
  const director = new Director(world);
  const hud =
    q.get('hud') === '0'
      ? null
      : createHud(renderer, {
          icons,
          painter: fx.painter,
          uiScale: () => num('uiscale', 1),
          run: () => director.run,
          showTimer: () => q.get('timer') === '1',
          activeKey: () => 'Q',
        });

  // 우두머리 체력바 자리 보기: 다른 쪽이 채울 칸을 점선으로만 그린다
  if (hud && q.get('bossslot') === '1') {
    hud.setBossBar((g, r) => {
      g.strokeStyle = P.paper;
      g.lineWidth = 1.5;
      g.setLineDash([6, 5]);
      g.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
      g.setLineDash([]);
    });
  }

  // 연출 목록: 누르면 그 연출만 되풀이한다
  for (const name of [...CORE_FX].filter((k) => k !== 'sfx')) {
    const a = document.createElement('a');
    const nq = new URLSearchParams(q);
    nq.set('fx', name);
    a.href = `?${nq.toString()}`;
    a.textContent = name;
    if (name === fxKind) a.setAttribute('aria-current', 'true');
    nav.appendChild(a);
  }

  const step = (): void => {
    world.step();
    director.tick();
    fx.play(world.fx, world);
    world.fx.length = 0;
  };

  // 정해진 시각까지 미리 돌린다
  const pre = Math.round(num('t', 0) / DT);
  for (let i = 0; i < pre; i++) {
    step();
    if (pre - i <= 90) renderer.draw(world, 1, DT);
  }

  const probe = canvas.getContext('2d')!;
  const flush = (): void => void probe.getImageData(0, 0, 1, 1);
  const med = (xs: number[]): number => {
    const s = [...xs].sort((a, b) => a - b);
    return s.length ? s[Math.floor(s.length / 2)]! : 0;
  };
  const p95 = (xs: number[]): number => {
    const s = [...xs].sort((a, b) => a - b);
    return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * 0.95))]! : 0;
  };

  let frame = 0;
  let last = performance.now();
  let acc = 0;
  const recent: number[] = [];

  /** 한 프레임을 정확히 한 틱으로 넘긴다 */
  const advance = (n = 1): number => {
    for (let i = 0; i < n; i++) {
      step();
      renderer.draw(world, 1, DT);
      frame++;
    }
    return frame;
  };

  // 재기: 평소 120프레임, 그다음 120프레임(2초) 동안 200마리를 잡는다
  const WARM = 90;
  const SPAN = 120;
  const phases: Record<'calm' | 'heavy', { js: number[]; full: number[]; fx: number[]; hud: number[]; peak: number }> = {
    calm: { js: [], full: [], fx: [], hud: [], peak: 0 },
    heavy: { js: [], full: [], fx: [], hud: [], peak: 0 },
  };
  let benchKills = 0;

  function benchFrame(): boolean {
    const f = frame - WARM;
    const heavy = f >= SPAN && f < SPAN * 2;
    world.step();
    director.tick();
    if (heavy) {
      const want = Math.round(((f - SPAN + 1) / SPAN) * 200);
      while (benchKills < want) {
        benchKills++;
        const es = world.enemies;
        let e: Enemy | undefined;
        for (let tries = 0; tries < 60 && !e; tries++) {
          const c = es[Math.floor(rnd() * es.length)];
          if (c && !c.dead && !c.boss && renderer.camera.sees(c.x, c.y, -20)) e = c;
        }
        if (e) director.killOne(e, benchKills % 25 === 0);
      }
    }
    const t0 = performance.now();
    fx.play(world.fx, world);
    world.fx.length = 0;
    const tPlay = performance.now() - t0;
    renderer.draw(world, 1, DT);
    const t1 = performance.now();
    flush();
    const t2 = performance.now();
    frame++;
    if (f >= 0 && f < SPAN * 2) {
      const ph = phases[heavy ? 'heavy' : 'calm'];
      ph.js.push(t1 - t0);
      ph.full.push(t2 - t0);
      ph.fx.push(fx.stats.ms + tPlay);
      ph.hud.push(hud ? hud.stats.ms : 0);
      ph.peak = Math.max(ph.peak, fx.stats.particles);
    }
    return f >= SPAN * 2 + 30;
  }

  const report = (): Record<string, number> => {
    const r: Record<string, number> = { kills: benchKills, dpr: renderer.camera.dpr, w: canvas.width, h: canvas.height };
    for (const name of ['calm', 'heavy'] as const) {
      const ph = phases[name];
      r[`${name}.js.med`] = +med(ph.js).toFixed(2);
      r[`${name}.js.p95`] = +p95(ph.js).toFixed(2);
      r[`${name}.js.max`] = +Math.max(0, ...ph.js).toFixed(2);
      r[`${name}.full.med`] = +med(ph.full).toFixed(2);
      r[`${name}.full.p95`] = +p95(ph.full).toFixed(2);
      r[`${name}.fx.med`] = +med(ph.fx).toFixed(2);
      r[`${name}.fx.p95`] = +p95(ph.fx).toFixed(2);
      r[`${name}.fx.max`] = +Math.max(0, ...ph.fx).toFixed(2);
      r[`${name}.hud.med`] = +med(ph.hud).toFixed(2);
      r[`${name}.particles.peak`] = ph.peak;
    }
    return r;
  };

  Object.assign(window, { __demo: { world, fx, hud, renderer, director }, __advance: advance, __frame: 0 });

  function loop(now: number): void {
    if (bench) {
      if (benchFrame()) {
        const r = report();
        Object.assign(window, { __bench: r });
        readout.textContent = Object.entries(r)
          .map(([k, v]) => `${k} ${v}`)
          .join('\n');
        return;
      }
      (window as unknown as { __frame: number }).__frame = frame;
      requestAnimationFrame(loop);
      return;
    }
    const real = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += real;
    let n = 0;
    while (acc >= DT && n < 5) {
      step();
      acc -= DT;
      n++;
    }
    if (n === 5) acc = 0;
    const t0 = performance.now();
    renderer.draw(world, acc / DT, real);
    recent.push(performance.now() - t0);
    if (recent.length > 90) recent.shift();
    frame++;
    if (frame % 15 === 0 && readout.style.display !== 'none') {
      readout.textContent = [
        `그리기 ${med(recent).toFixed(2)} ms · 연출 ${fx.stats.ms.toFixed(2)} ms · HUD ${(hud?.stats.ms ?? 0).toFixed(2)} ms`,
        `입자 ${fx.stats.particles} · 숫자 ${fx.stats.numbers} · 잡은 닭 ${director.kills}`,
        `등록된 연출 ${fxKinds().length}${fxKind ? ` · 보는 중: ${fxKind}` : ''}`,
      ].join('\n');
    }
    (window as unknown as { __frame: number }).__frame = frame;
    requestAnimationFrame(loop);
  }

  if (manual) {
    advance(2);
    (window as unknown as { __frame: number }).__frame = 100;
  } else {
    requestAnimationFrame(loop);
  }
}

void main();
