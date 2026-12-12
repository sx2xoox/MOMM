/**
 * 렌더 시연장의 가짜 싸움터. 시뮬레이션 없이 WorldView 꼴만 흉내 낸다:
 * 밤손님은 원을 그리며 걷고, 닭은 무리 지어 맴돌고, 탄과 장판은 정해진 박자로 돌고 돈다.
 * 같은 설정·같은 시각이면 같은 장면이 나온다(화면 갈무리를 견주기 위해).
 */
import { clamp01, hash01, TAU } from '@/core/math';
import { EMPTY_INPUT } from '@/input/types';
import { BULLET_SHAPES } from '@/render/bullets';
import type { Anim, BulletLook, ChickenLook, TrailKind, ZoneVisual } from '@/render/look';
import { P } from '@/render/palette';
import { Affixes, Bosses, Enemies } from '@/sim/registry';
import { CAST, castLook } from '../gallery/cast';
import { ALLIES, GUESTS, PROPS, TOOLS } from '../gallery/guests';
import { DT } from '@/sim/types';
import type {
  Ally,
  AllyDef,
  Arena,
  CombatState,
  Enemy,
  EnemyDef,
  EnemyTier,
  FxEvent,
  Pickup,
  PickupKind,
  Player,
  Projectile,
  ProjectileDef,
  Prop,
  StatSheet,
  StatusId,
  WorldView,
  Zone,
  ZoneShape,
} from '@/sim/types';

export type DemoScene = 'fight' | 'crowd' | 'zones' | 'calm' | 'cast';

export interface DemoConfig {
  ground: string;
  /** 실제 경(BiomeDef)의 id. 비우면 바닥 이름에 딸린 기본 분위기를 쓴다 */
  biome: string;
  seed: number;
  w: number;
  h: number;
  scene: DemoScene;
  chickens: number;
  bullets: number;
  zones: number;
  pickups: number;
  props: number;
  players: number;
  boss: string;
  /** 0..1 고정, 음수면 천천히 오르내린다 */
  dawn: number;
  /** zones 장면: 꼴과 진영, 단계 */
  shape: 'mix' | ZoneShape['kind'];
  zteam: 'mix' | 0 | 1;
  zphase: 'cycle' | 'tele' | 'on';
  /** 실제 콘텐츠의 닭을 쓴다 (등록되어 있을 때) */
  realEnemies: boolean;
  /** 장면의 중심을 싸움터의 어디에 둘까: -1..1 (0 = 한가운데, ±1 = 벽) */
  atX: number;
  atY: number;
  /** 밤손님들이 드는 연장을 연장 목록에서 이만큼 밀어서 고른다 (0 · 8 · 16 이면 스물넷을 다 본다) */
  toolShift: number;
  /** 닭의 크기 배율(정예처럼 커진 닭이 구운 그림과 어긋나지 않는지 볼 때) */
  chickenScale: number;
}

// ── 생김새 ──────────────────────────────────────────────────────────────────
// 닭은 그림 미리보기(tools/gallery)의 출연진을 그대로 쓴다. 떠다니는 닭 귀신만 여기서 더한다(나는 닭의 길을 보려고).

const GHOST: ChickenLook = { body: 'ghost', size: 32, palette: { body: '#e4e8ee', comb: '#d98a7c' }, eye: 'hollow', comb: 'droop', tail: 'none' };

function enemyDef(id: string, name: string, tier: EnemyTier, look: ChickenLook, radius: number, flying = false): EnemyDef {
  return { id, name: { ko: name }, blurb: { ko: name }, tier, look, hp: 30, speed: 60, radius, touch: 5, xp: 1, move: { kind: 'chase' }, flying };
}

/** 판정 원은 키의 0.43배쯤 (실제 콘텐츠의 닭들과 같은 비율) */
const radiusOf = (look: ChickenLook): number => Math.round(look.size * 0.43);

const castDef = (id: string, tier: EnemyTier, flying = false): EnemyDef => {
  const c = CAST.find((m) => m.id === id)!;
  return enemyDef(`demo.${id}`, c.name, tier, c.look, radiusOf(c.look), flying);
};

const DEMO_ENEMIES = {
  chick: castDef('byeongari', 'fodder'),
  hen: castDef('amtak', 'grunt'),
  rooster: castDef('jangdak', 'heavy'),
  fighter: castDef('ssaumdak', 'heavy'),
  crower: castDef('ureumdak', 'heavy'),
  black: castDef('ogolgye', 'grunt'),
  egg: castDef('dalgyalgwisin', 'fodder'),
  roast: castDef('tongdak', 'grunt'),
  bone: castDef('ppyeodak', 'grunt'),
  feet: castDef('dakbal', 'fodder'),
  head: castDef('dakdaegari', 'grunt', true),
  fat: castDef('ssiamtak', 'elite'),
  spear: castDef('kkochi', 'grunt'),
  shield: castDef('sottukkeong', 'heavy'),
  noble: castDef('yangban', 'heavy'),
  ghost: enemyDef('demo.ghost', '닭 귀신', 'grunt', GHOST, 13, true),
  boss: enemyDef('demo.boss', '금관 쓴 장닭', 'elite', castLook('udumeori'), 58),
};

/** 줄 세워 볼 때의 차례 (출연진 열다섯 + 닭 귀신) */
const LINEUP: EnemyDef[] = [
  DEMO_ENEMIES.chick,
  DEMO_ENEMIES.hen,
  DEMO_ENEMIES.rooster,
  DEMO_ENEMIES.fighter,
  DEMO_ENEMIES.crower,
  DEMO_ENEMIES.black,
  DEMO_ENEMIES.egg,
  DEMO_ENEMIES.roast,
  DEMO_ENEMIES.bone,
  DEMO_ENEMIES.feet,
  DEMO_ENEMIES.head,
  DEMO_ENEMIES.fat,
  DEMO_ENEMIES.spear,
  DEMO_ENEMIES.shield,
  DEMO_ENEMIES.noble,
  DEMO_ENEMIES.ghost,
];

const MINIONS: EnemyDef[] = [
  DEMO_ENEMIES.chick,
  DEMO_ENEMIES.chick,
  DEMO_ENEMIES.hen,
  DEMO_ENEMIES.hen,
  DEMO_ENEMIES.black,
  DEMO_ENEMIES.egg,
  DEMO_ENEMIES.bone,
  DEMO_ENEMIES.roast,
  DEMO_ENEMIES.ghost,
  DEMO_ENEMIES.feet,
  DEMO_ENEMIES.spear,
  DEMO_ENEMIES.head,
  DEMO_ENEMIES.hen,
  DEMO_ENEMIES.chick,
];
const LEADERS: EnemyDef[] = [DEMO_ENEMIES.rooster, DEMO_ENEMIES.fighter, DEMO_ENEMIES.shield, DEMO_ENEMIES.crower, DEMO_ENEMIES.noble];

// ── 탄 ─────────────────────────────────────────────────────────────────────

function bulletDef(id: string, look: BulletLook, radius: number): ProjectileDef {
  return { id, look, radius };
}

const MINE: Array<{ def: ProjectileDef; speed: number; spread: number }> = [
  { def: bulletDef('demo.stone', { shape: 'stone', trail: 'line' }, 4), speed: 620, spread: 0.08 },
  { def: bulletDef('demo.arrow', { shape: 'arrow', trail: 'line', glow: 0.2 }, 4), speed: 760, spread: 0.03 },
  { def: bulletDef('demo.wisp', { shape: 'wisp', color: P.wisp, glow: 0.8, trail: 'ember' }, 7), speed: 260, spread: 0.5 },
  { def: bulletDef('demo.needle', { shape: 'needle', color: P.venom, trail: 'none' }, 2.5), speed: 820, spread: 0.2 },
  { def: bulletDef('demo.shard', { shape: 'shard', color: P.ice, glow: 0.35, trail: 'frost' }, 5), speed: 520, spread: 0.12 },
  { def: bulletDef('demo.blade', { shape: 'blade', color: P.jade, scale: 1.2 }, 11), speed: 420, spread: 0.3 },
  { def: bulletDef('demo.inkdrop', { shape: 'ink', color: P.shade, trail: 'ink' }, 5), speed: 380, spread: 0.25 },
  { def: bulletDef('demo.coin', { shape: 'coin', color: P.moon, spin: 9, trail: 'dots' }, 5), speed: 460, spread: 0.3 },
];

const THEIRS: Array<{ def: ProjectileDef; speed: number; lob?: boolean }> = [
  { def: bulletDef('eb.pellet', { shape: 'pellet', glow: 0.3 }, 5), speed: 150 },
  { def: bulletDef('eb.pellet', { shape: 'pellet', glow: 0.3 }, 5), speed: 190 },
  { def: bulletDef('eb.feather', { shape: 'feather', trail: 'line' }, 5), speed: 280 },
  { def: bulletDef('eb.seed', { shape: 'seed', color: P.persimmon }, 4.5), speed: 170 },
  { def: bulletDef('eb.bone', { shape: 'bone', color: P.bone, spin: 7 }, 6), speed: 160 },
  { def: bulletDef('eb.ember', { shape: 'flame', color: P.persimmon, glow: 0.9, trail: 'ember' }, 7), speed: 100 },
  { def: bulletDef('eb.kernel', { shape: 'kernel', color: P.gardeniaLit, glow: 0.2 }, 3.5), speed: 210 },
  { def: bulletDef('eb.shard', { shape: 'shard', color: P.dawnHot, trail: 'frost' }, 5), speed: 230 },
  { def: bulletDef('eb.ink', { shape: 'ink', color: P.cinnabar, trail: 'ink' }, 6), speed: 130 },
  { def: bulletDef('eb.egg', { shape: 'egg', color: P.henCream }, 8), speed: 0, lob: true },
];

// ── 장판 ───────────────────────────────────────────────────────────────────

export const ZONE_VISUALS: readonly ZoneVisual[] = [
  'telegraph',
  'fire',
  'slam',
  'dawn',
  'poison',
  'shock',
  'beam',
  'web',
  'ink',
  'shadow',
  'frost',
  'moon',
  'wind',
  'heal',
  'gonu',
];
const FRIENDLY_VISUALS: readonly ZoneVisual[] = ['frost', 'moon', 'wind', 'heal', 'ink', 'shadow', 'poison', 'shock', 'fire', 'beam', 'gonu'];
const SHAPE_KINDS: ReadonlyArray<ZoneShape['kind']> = ['circle', 'cone', 'line', 'ring', 'rect'];

function makeShape(kind: ZoneShape['kind'], size: number): ZoneShape {
  switch (kind) {
    case 'circle':
      return { kind, r: size };
    case 'ring':
      return { kind, r: size * 1.15, width: Math.max(22, size * 0.36) };
    case 'rect':
      return { kind, w: size * 2.1, h: size * 1.1 };
    case 'cone':
      return { kind, r: size * 1.9, arc: 1.0 };
    case 'line':
      return { kind, len: size * 3.4, width: Math.max(26, size * 0.42) };
  }
}

// ── 그 밖 ──────────────────────────────────────────────────────────────────

const PROPS_BY_GROUND: Record<string, string[]> = {
  yard: ['jangdok', 'jipdeomi', 'ultari', 'moitong', 'sure', 'hwaetdae'],
  alley: ['pojangmacha', 'deungrong', 'gireumtong', 'sure', 'jangdok'],
  hatchery: ['dungji', 'aldeomi', 'seoksun', 'bawi'],
  grove: ['jajak', 'geuruteogi', 'ppuri', 'bawi', 'sotdae'],
  sunroot: ['hwaro', 'ppuri', 'jangseungdol', 'sotdae', 'bawi'],
};

const PICKUP_KINDS: PickupKind[] = ['coin', 'heal', 'magnet', 'bomb', 'chest', 'egg', 'feather'];
const STATUS_IDS: StatusId[] = ['burn', 'poison', 'chill', 'freeze', 'shock', 'curse', 'stun', 'slow'];
const CHARS = GUESTS.map((c) => c.id);
const TOOL_IDS = TOOLS.map((t) => t.id);
const NAMES = ['나', '달님이', '밤톨', '솔바람', '먹구름', '이슬', '돌쇠', '개똥이'];

const stats: StatSheet = { get: () => 0, setMods: () => {}, clearMods: () => {}, setBase: () => {} };

const allyDef = (id: string, name: string, radius: number): AllyDef => ({ id, name: { ko: name }, rig: id, radius, life: Infinity, brain: () => {} });
const ALLY_RADIUS: Record<string, number> = { heosuabi: 12, jangseung: 13, wisp: 8, geurimja: 11, paengi: 7, saekki: 7, banditbul: 9, dukkeobi_saekki: 6 };
const ALLY_DEFS = ALLIES.map((a) => allyDef(a.id, a.name, ALLY_RADIUS[a.id] ?? 8));
/** 제자리를 지키는 아군 */
const ALLY_FIXED = new Set(['heosuabi', 'jangseung']);

interface Flock {
  angle: number;
  dist: number;
  spin: number;
  size: number;
}

interface Member {
  flock: number;
  ox: number;
  oy: number;
  phase: number;
  mode: number;
}

interface Shot {
  life: number;
  max: number;
  kind: number;
  lobFrom: { x: number; y: number };
}

interface ZoneSlot {
  cycle: number;
  offset: number;
}

export class DemoWorld implements WorldView {
  time = 0;
  tick = 0;
  readonly isHost = true;
  readonly arena: Arena;
  readonly players: Player[] = [];
  readonly enemies: Enemy[] = [];
  readonly projectiles: Projectile[] = [];
  readonly zones: Zone[] = [];
  readonly pickups: Pickup[] = [];
  readonly allies: Ally[] = [];
  readonly props: Prop[] = [];
  readonly combat: CombatState;
  readonly fx: FxEvent[] = [];

  private nextId = 1;
  private flocks: Flock[] = [];
  private members: Member[] = [];
  private shots: Shot[] = [];
  private slots: ZoneSlot[] = [];
  private bossEnemy: Enemy | null = null;
  private cx = 0;
  private cy = 0;

  constructor(readonly cfg: DemoConfig) {
    this.arena = { biomeId: cfg.biome || `demo.${cfg.ground}`, w: cfg.w, h: cfg.h, seed: cfg.seed, ground: cfg.ground };
    this.combat = { objective: 'purge', progress: 0.4, count: 4, goal: 10, time: 0, cleared: false, dawn: Math.max(0, cfg.dawn), bossId: -1, flocks: 0 };
    this.cx = cfg.atX * (cfg.w / 2 - 150);
    this.cy = cfg.atY === 0 ? Math.min(60, cfg.h * 0.08) : cfg.atY * (cfg.h / 2 - 130);
    if (cfg.scene === 'cast') {
      this.cx = 0;
      this.cy = 0;
    }
    if (!Affixes.has('demoHot')) {
      Affixes.define({ id: 'demoHot', name: { ko: '불붙은' }, desc: { ko: '불붙은' }, aura: { kind: 'flame', color: P.persimmon } });
      Affixes.define({ id: 'demoHard', name: { ko: '단단한' }, desc: { ko: '단단한' }, aura: { kind: 'glow', color: P.dawn } });
    }
    this.buildPlayers();
    this.buildProps();
    this.buildEnemies();
    this.buildShots();
    this.buildZones();
    this.buildPickups();
    this.buildAllies();
    // 첫 프레임부터 제자리에 있게 한 틱 돌린다
    this.step();
    for (const b of [...this.players, ...this.enemies, ...this.projectiles, ...this.allies]) {
      b.px = b.x;
      b.py = b.y;
    }
  }

  private rnd(n: number): number {
    return hash01(n * 7919 + this.cfg.seed * 104729);
  }

  private buildPlayers(): void {
    const n = Math.max(1, Math.min(CHARS.length, this.cfg.players));
    for (let slot = 0; slot < n; slot++) {
      this.players.push({
        gauges: {},
        id: this.nextId++,
        x: 0,
        y: 0,
        px: 0,
        py: 0,
        vx: 0,
        vy: 0,
        radius: 12,
        slot,
        local: slot === 0,
        name: NAMES[slot]!,
        charId: CHARS[slot]!,
        hurtRadius: 5,
        aim: 0,
        aimDist: 220,
        facing: 1,
        hp: 80,
        maxHp: 100,
        shield: slot === 1 ? 20 : 0,
        alive: true,
        downed: false,
        revive: 0,
        iframes: 0,
        dashT: 0,
        dashCharges: 2,
        dashMax: 2,
        dashRecharge: 0,
        hurtT: 0,
        recoil: 0,
        moveAmt: 1,
        level: 3,
        stats,
        weapon: { defId: TOOL_IDS[(slot + this.cfg.toolShift) % TOOL_IDS.length]!, level: 1, awakened: false, cd: 0, charge: 0, shots: 0 },
        skills: [],
        cards: [],
        sets: [],
        activeCd: 0,
        activeMaxCd: 8,
        statuses: [],
        coins: 0,
        kills: 0,
        damageDealt: 0,
        damageTaken: 0,
        input: { ...EMPTY_INPUT },
      });
    }
  }

  private addProp(defId: string, x: number, y: number): void {
    const dim = PROPS.find((d) => d.id === defId);
    this.props.push({
      id: this.nextId++,
      defId,
      x,
      y,
      r: dim?.r ?? 0,
      w: dim?.rect?.[0] ?? 0,
      h: dim?.rect?.[1] ?? 0,
      solid: true,
      hp: dim?.breaks ? 30 : Infinity,
      shake: 0,
      dead: false,
    });
  }

  private buildProps(): void {
    if (this.cfg.scene === 'cast') {
      // 소품 열아홉 가지를 위아래 두 줄로
      const top = PROPS.slice(0, 10);
      const bottom = PROPS.slice(10);
      top.forEach((d, i) => this.addProp(d.id, this.cx - 545 + i * 121, this.cy - 262));
      bottom.forEach((d, i) => this.addProp(d.id, this.cx - 520 + i * 130, this.cy + 264));
      return;
    }
    const ids = PROPS_BY_GROUND[this.cfg.ground] ?? PROPS_BY_GROUND.yard!;
    const { w, h } = this.cfg;
    for (let i = 0; i < this.cfg.props; i++) {
      const defId = ids[i % ids.length]!;
      // 가운데 길은 비워 둔다
      let x = 0;
      let y = 0;
      for (let k = 0; k < 6; k++) {
        x = (this.rnd(i * 13 + k * 101 + 1) - 0.5) * (w - 180);
        y = (this.rnd(i * 13 + k * 101 + 2) - 0.5) * (h - 200);
        if (Math.hypot(x - this.cx, (y - this.cy) * 1.3) > 230) break;
      }
      this.addProp(defId, x, y);
    }
  }

  private pickDef(i: number, leader: boolean): EnemyDef {
    if (this.cfg.realEnemies) {
      const all = Enemies.all();
      const pool = all.filter((d) => (leader ? d.tier === 'heavy' || d.tier === 'elite' : d.tier === 'fodder' || d.tier === 'grunt'));
      const from = pool.length > 0 ? pool : all;
      if (from.length > 0) return from[Math.floor(this.rnd(i * 3 + 5) * from.length)]!;
    }
    const pool = leader ? LEADERS : MINIONS;
    return pool[Math.floor(this.rnd(i * 3 + 5) * pool.length)]!;
  }

  private makeEnemy(def: EnemyDef): Enemy {
    return {
      lockImmune: 0,
      id: this.nextId++,
      x: 0,
      y: 0,
      px: 0,
      py: 0,
      vx: 0,
      vy: 0,
      radius: def.radius,
      defId: def.id,
      def,
      kx: 0,
      ky: 0,
      facing: 1,
      hp: def.hp,
      maxHp: def.hp,
      anim: 'walk',
      animT: 0,
      flockId: -1,
      rank: 1,
      leader: false,
      promotions: 0,
      affixes: [],
      elite: false,
      boss: null,
      statuses: {},
      targetId: 0,
      spawnT: 0,
      crow: 0,
      flashT: 0,
      scale: 1,
      flying: def.flying === true,
      dead: false,
      auth: true,
      data: {},
    };
  }

  /** 줄 세워 보기: 출연진을 두 줄로. 윗줄은 왼쪽을, 아랫줄은 오른쪽을 본다 */
  private buildLineup(): void {
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < LINEUP.length; i++) {
        const e = this.makeEnemy(LINEUP[i]!);
        e.facing = row === 0 ? -1 : 1;
        e.leader = row === 1 && (i === 2 || i === 13);
        e.elite = row === 1 && i === 11;
        if (e.elite) e.affixes = ['demoHard'];
        if (e.leader || e.elite) e.hp = e.maxHp * 0.6;
        this.enemies.push(e);
      }
    }
  }

  private buildEnemies(): void {
    if (this.cfg.scene === 'cast') {
      this.buildLineup();
      return;
    }
    const n = this.cfg.chickens;
    const crowd = this.cfg.scene === 'crowd';
    const per = crowd ? 16 : 12;
    const flockCount = Math.max(1, Math.ceil(n / per));
    const reachX = Math.min(this.cfg.w / 2 - 120, crowd ? 430 : 620);
    for (let f = 0; f < flockCount; f++) {
      this.flocks.push({
        angle: (f / flockCount) * TAU + this.rnd(f + 900) * 0.7,
        dist: crowd ? 90 + this.rnd(f + 40) * (reachX - 90) : 190 + this.rnd(f + 40) * (reachX - 190),
        spin: (this.rnd(f + 70) - 0.5) * 0.16,
        size: 0,
      });
    }
    for (let i = 0; i < n; i++) {
      const f = i % flockCount;
      const flock = this.flocks[f]!;
      const rank = flock.size++;
      const leader = rank === 0;
      const def = this.pickDef(i, leader);
      const e = this.makeEnemy(def);
      e.scale = this.cfg.chickenScale;
      e.flockId = f;
      e.rank = rank;
      e.leader = leader;
      if (leader) {
        e.promotions = f % 4 === 3 ? 2 : f % 4 === 2 ? 1 : 0;
        if (e.promotions > 0) e.affixes = [f % 2 ? 'demoHot' : 'demoHard'];
        e.hp = e.maxHp * (0.35 + 0.6 * this.rnd(i + 3));
        // 시뮬레이션과 같이: 대장으로 올라설 때마다 1.12배, 단단한 수식어는 1.08배
        e.scale *= 1.12 ** e.promotions * (e.affixes[0] === 'demoHard' ? 1.08 : 1);
      }
      e.radius = def.radius * e.scale;
      const spread = 26 + Math.sqrt(rank) * (crowd ? 15 : 17);
      const a = this.rnd(i * 5 + 1) * TAU;
      this.members.push({
        flock: f,
        ox: leader ? 0 : Math.cos(a) * spread,
        oy: leader ? 0 : Math.sin(a) * spread * 0.7,
        phase: this.rnd(i * 5 + 2),
        mode: this.rnd(i * 5 + 3),
      });
      this.enemies.push(e);
    }
    // 정예 둘
    if (n >= 20) {
      for (let k = 0; k < 2; k++) {
        const def = k === 0 ? DEMO_ENEMIES.fat : DEMO_ENEMIES.fighter;
        const e = this.makeEnemy(def);
        e.elite = true;
        e.hp = e.maxHp * (k === 0 ? 0.55 : 0.8);
        e.affixes = [k === 0 ? 'demoHard' : 'demoHot'];
        this.flocks.push({ angle: 0.9 + k * 2.6, dist: 250 + k * 60, spin: 0.05 - k * 0.11, size: 1 });
        this.members.push({ flock: this.flocks.length - 1, ox: 0, oy: 0, phase: 0.31 * (k + 1), mode: 0.9 });
        this.enemies.push(e);
      }
    }
    if (this.cfg.boss !== '0') {
      const real = Bosses.find(this.cfg.boss);
      const def = real
        ? { ...enemyDef(`demo.${real.id}`, real.name.ko, 'elite', real.look, real.radius) }
        : DEMO_ENEMIES.boss;
      const e = this.makeEnemy(def);
      e.maxHp = 2000;
      e.hp = 1300;
      e.boss = { defId: real?.id ?? 'demo', phase: 0, phaseT: 0, invuln: false, bark: null, barkT: 0, introT: 0, thresholds: [0.66, 0.33] };
      this.bossEnemy = e;
      this.combat.bossId = e.id;
      this.enemies.push(e);
    }
    this.combat.flocks = flockCount;
  }

  private makeShot(team: 0 | 1, def: ProjectileDef): Projectile {
    return {
      id: this.nextId++,
      x: 0,
      y: 0,
      px: 0,
      py: 0,
      vx: 0,
      vy: 0,
      radius: def.radius,
      defId: def.id,
      def,
      team,
      ownerId: 0,
      auth: true,
      angle: 0,
      speed: 0,
      life: 0,
      age: 0,
      damage: 5,
      element: 'phys',
      knockback: 0,
      pierce: 0,
      bounce: 0,
      z: 0,
      status: null,
      source: { kind: team === 0 ? 'weapon' : 'env', id: 'demo' },
      args: [],
      seed: 0,
      hitIds: [],
      tx: 0,
      ty: 0,
      dead: false,
    };
  }

  /** 줄 세워 보기: 탄 꼴 스물두 가지를 진영마다 한 줄씩, 천천히 흘려보낸다 */
  private buildShotLanes(): void {
    const trails: TrailKind[] = ['none', 'line', 'dots', 'smoke', 'spark', 'ink', 'frost', 'ember'];
    const teams: Array<0 | 1> = [0, 1];
    for (const team of teams) {
      BULLET_SHAPES.forEach((shape, i) => {
        const look: BulletLook = { shape, trail: trails[i % trails.length]!, glow: i % 3 === 0 ? 0.6 : 0, spin: shape === 'coin' || shape === 'bone' || shape === 'star' ? 6 : 0 };
        const p = this.makeShot(team, bulletDef(`demo.lane.${shape}.${team}`, look, shape === 'needle' ? 3 : 5.5));
        p.angle = team === 0 ? 0 : Math.PI;
        p.speed = 46;
        p.vx = Math.cos(p.angle) * p.speed;
        p.vy = 0;
        p.x = this.cx - 580 + i * 55;
        p.y = this.cy + (team === 0 ? -190 : -214);
        // 포물선으로 던지는 탄도 하나씩: 그림자에서 떠 있는 모습
        if (shape === 'egg' || shape === 'ricecake') p.z = 26;
        p.life = 99;
        p.source.kind = 'env';
        this.projectiles.push(p);
        this.shots.push({ life: 0, max: 99, kind: 0, lobFrom: { x: 0, y: 0 } });
      });
    }
  }

  private buildShots(): void {
    if (this.cfg.scene === 'cast') {
      this.buildShotLanes();
      return;
    }
    const n = this.cfg.bullets;
    const mine = Math.round(n * 0.34);
    for (let i = 0; i < n; i++) {
      const team: 0 | 1 = i < mine ? 0 : 1;
      const kind = team === 0 ? (i * 7) % MINE.length : Math.floor(this.rnd(i + 11) * THEIRS.length);
      const def = team === 0 ? MINE[kind]!.def : THEIRS[kind]!.def;
      const p = this.makeShot(team, def);
      const max = team === 0 ? 0.5 + this.rnd(i + 21) * 0.5 : 2.2 + this.rnd(i + 21) * 2.6;
      this.projectiles.push(p);
      // 처음에는 수명이 고루 흩어져 있게
      this.shots.push({ life: -this.rnd(i + 31) * max, max, kind, lobFrom: { x: 0, y: 0 } });
    }
  }

  private fire(i: number): void {
    const p = this.projectiles[i]!;
    const s = this.shots[i]!;
    p.id = this.nextId++;
    p.age = 0;
    p.z = 0;
    s.life = 0;
    if (p.team === 0) {
      const owner = this.players[i % this.players.length]!;
      const spec = MINE[s.kind]!;
      p.ownerId = owner.slot;
      p.angle = owner.aim + (this.rnd(p.id) - 0.5) * 2 * spec.spread;
      p.speed = spec.speed;
      // 시뮬레이션과 같은 자리: 몸 중심에서 조준 방향으로 18 (src/sim/internal.ts 의 MUZZLE_DIST)
      p.x = owner.x + Math.cos(owner.aim) * 18;
      p.y = owner.y + Math.sin(owner.aim) * 18;
      p.source.kind = 'weapon';
    } else {
      const spec = THEIRS[s.kind]!;
      const boss = this.bossEnemy;
      const fromBoss = boss !== null && i % 3 !== 0;
      let src: { x: number; y: number };
      if (fromBoss) {
        src = boss;
        // 돌아가는 꽃 모양
        p.angle = this.time * 0.9 + (i % 12) * (TAU / 12) + Math.floor(this.time / 0.6) * 0.21;
      } else {
        const e = this.enemies[Math.floor(this.rnd(p.id + 3) * Math.max(1, this.enemies.length))];
        src = e ?? { x: this.cx + 300, y: this.cy };
        const target = this.players[0]!;
        p.angle = Math.atan2(target.y - src.y, target.x - src.x) + (this.rnd(p.id + 5) - 0.5) * 0.7;
      }
      p.ownerId = -1;
      p.speed = spec.speed;
      p.x = src.x;
      p.y = src.y - 6;
      if (spec.lob) {
        const d = 120 + this.rnd(p.id + 9) * 220;
        p.tx = p.x + Math.cos(p.angle) * d;
        p.ty = p.y + Math.sin(p.angle) * d;
        s.lobFrom.x = p.x;
        s.lobFrom.y = p.y;
        s.max = 1.1;
      }
    }
    p.vx = Math.cos(p.angle) * p.speed;
    p.vy = Math.sin(p.angle) * p.speed;
    p.px = p.x;
    p.py = p.y;
    p.life = s.max;
  }

  private buildZones(): void {
    if (this.cfg.scene === 'cast') return;
    for (let j = 0; j < this.cfg.zones; j++) {
      this.slots.push({ cycle: -1, offset: this.rnd(j + 500) * 3.6 });
      this.zones.push({
        id: this.nextId++,
        team: 1,
        ownerId: -1,
        auth: true,
        x: 0,
        y: 0,
        angle: 0,
        shape: { kind: 'circle', r: 60 },
        visual: 'telegraph',
        color: null,
        age: 0,
        delay: 0.9,
        duration: 2.2,
        pulse: 0,
        dead: true,
      });
    }
  }

  private placeZone(j: number, cycle: number): void {
    const z = this.zones[j]!;
    const cfg = this.cfg;
    const n = this.zones.length;
    z.id = this.nextId++;
    z.dead = false;
    z.pulse = 0;
    if (cfg.scene === 'zones') {
      // 한눈에 견주는 표: 5칸 × 3줄
      const cols = 5;
      const col = j % cols;
      const row = Math.floor(j / cols);
      const rows = Math.ceil(n / cols);
      const kind = cfg.shape === 'mix' ? SHAPE_KINDS[(j + row) % SHAPE_KINDS.length]! : cfg.shape;
      z.visual = ZONE_VISUALS[j % ZONE_VISUALS.length]!;
      z.team = cfg.zteam === 'mix' ? (FRIENDLY_VISUALS.includes(z.visual) && j % 2 === 0 ? 0 : 1) : cfg.zteam;
      z.shape = makeShape(kind, 62);
      z.x = this.cx + (col - (cols - 1) / 2) * 236 - (kind === 'line' || kind === 'cone' ? 80 : 0);
      z.y = this.cy + (row - (rows - 1) / 2) * 216;
      z.angle = kind === 'cone' || kind === 'line' ? 0 : kind === 'rect' ? 0.2 : 0;
      z.delay = 1.2;
      z.duration = z.visual === 'slam' || z.visual === 'telegraph' ? 0 : 2.4;
      return;
    }
    const k = j * 31 + cycle * 17;
    const vi = (j + cycle) % ZONE_VISUALS.length;
    z.visual = ZONE_VISUALS[vi]!;
    const friendly = FRIENDLY_VISUALS.includes(z.visual) && (j + cycle) % 3 === 0;
    z.team = cfg.zteam === 'mix' ? (friendly ? 0 : 1) : cfg.zteam;
    const kind = cfg.shape === 'mix' ? SHAPE_KINDS[(j * 2 + cycle) % SHAPE_KINDS.length]! : cfg.shape;
    const size = 46 + this.rnd(k + 1) * 44;
    z.shape = makeShape(kind, size);
    const a = this.rnd(k + 2) * TAU;
    const d = 110 + this.rnd(k + 3) * 300;
    z.x = this.cx + Math.cos(a) * d * 1.25;
    z.y = this.cy + Math.sin(a) * d * 0.72;
    z.angle = kind === 'circle' || kind === 'ring' ? 0 : this.rnd(k + 4) * TAU;
    z.delay = 0.9;
    z.duration = z.visual === 'slam' || z.visual === 'telegraph' || z.visual === 'beam' ? 0 : 2.2;
  }

  private addPickup(kind: PickupKind, x: number, y: number, value: number, age: number): void {
    this.pickups.push({ id: this.nextId++, kind, x, y, px: x, py: y, value, age, towardId: -1, dead: false });
  }

  private buildPickups(): void {
    if (this.cfg.scene === 'cast') {
      // 줍는 것 전부: 낟알 세 크기, 엽전 세 크기, 나머지 여섯
      const row: Array<[PickupKind, number]> = [['xp', 1], ['xp', 4], ['xp', 10], ['coin', 1], ['coin', 5], ['coin', 9], ['heal', 1], ['magnet', 1], ['bomb', 1], ['chest', 1], ['egg', 1], ['feather', 1]];
      row.forEach(([kind, value], i) => this.addPickup(kind, this.cx - 330 + i * 60, this.cy + 186, value, 2 + i * 0.3));
      return;
    }
    const n = this.cfg.pickups;
    for (let i = 0; i < n; i++) {
      const special = i % 9 === 0;
      const kind: PickupKind = special ? PICKUP_KINDS[Math.floor(i / 9) % PICKUP_KINDS.length]! : 'xp';
      const a = this.rnd(i + 700) * TAU;
      const d = 40 + this.rnd(i + 701) * 380;
      const x = this.cx + Math.cos(a) * d * 1.2;
      const y = this.cy + Math.sin(a) * d * 0.75;
      const value = kind === 'xp' ? (i % 7 === 0 ? 10 : i % 3 === 0 ? 4 : 1) : kind === 'coin' ? 1 + (i % 3) * 4 : 1;
      this.addPickup(kind, x, y, value, 1 + this.rnd(i) * 4);
    }
  }

  private buildAllies(): void {
    if (this.cfg.scene === 'zones') return;
    for (let i = 0; i < ALLY_DEFS.length; i++) {
      const def = ALLY_DEFS[i]!;
      this.allies.push({
        id: this.nextId++,
        x: 0,
        y: 0,
        px: 0,
        py: 0,
        vx: 0,
        vy: 0,
        radius: def.radius,
        defId: def.id,
        def,
        ownerId: 0,
        auth: true,
        facing: 1,
        anim: 'idle',
        animT: 0,
        life: Infinity,
        hp: 10,
        data: {},
        dead: false,
      });
    }
  }

  step(): void {
    this.time += DT;
    this.tick++;
    const t = this.time;
    const cfg = this.cfg;
    this.combat.time = t;
    this.combat.dawn = cfg.dawn >= 0 ? cfg.dawn : clamp01(0.5 - 0.62 * Math.cos(t * 0.35));

    if (cfg.scene === 'cast') {
      this.stepCast();
      return;
    }

    // 밤손님: 원을 그리며 걷는다
    const still = cfg.scene === 'zones';
    for (const p of this.players) {
      p.px = p.x;
      p.py = p.y;
      const R = still ? 0 : 96 + (p.slot % 4) * 58 + (p.slot >= 4 ? 30 : 0);
      const a = t * (0.52 - (p.slot % 4) * 0.07) * (p.slot % 2 ? -1 : 1) + p.slot * 1.9;
      const down = p.slot === 2;
      if (down) {
        p.x = this.cx - 150;
        p.y = this.cy + 120;
        p.downed = true;
        p.revive = (t * 0.25) % 1;
        p.moveAmt = 0;
      } else {
        p.x = this.cx + Math.cos(a) * R + (still && p.slot > 0 ? (p.slot % 2 ? 1 : -1) * Math.ceil(p.slot / 2) * 60 : 0);
        p.y = this.cy + Math.sin(a) * R * 0.72;
        p.moveAmt = still ? 0 : 1;
      }
      p.vx = (p.x - p.px) / DT;
      p.vy = (p.y - p.py) / DT;
      p.aim = still ? -0.5 + p.slot * 0.8 : a + Math.PI * 0.5 + Math.sin(t * 0.8 + p.slot) * 1.5;
      p.weapon.charge = (t * 0.7 + p.slot * 0.2) % 1;
      p.facing = Math.cos(p.aim) >= 0 ? 1 : -1;
      p.input.aim = p.aim;
      // 쏘는 박자
      const beat = (t * 5 + p.slot * 0.3) % 1;
      p.recoil = down ? 0 : Math.max(0, 1 - beat * 3);
      // 6초마다 구르고, 9초마다 한 대 맞는다
      const dashClock = (t + p.slot * 1.7) % 6;
      p.dashT = !down && !still && dashClock < 0.2 ? 0.2 - dashClock : 0;
      const hurtClock = (t + 3 + p.slot * 2.3) % 9;
      p.iframes = !down && hurtClock < 0.7 ? 0.7 - hurtClock : p.dashT;
      p.hurtT = hurtClock < 0.3 ? 1 - hurtClock / 0.3 : 0;
    }
    const me = this.players[0]!;

    // 닭: 무리 지어 맴돈다
    const es = this.enemies;
    const nm = this.members.length;
    for (let i = 0; i < nm; i++) {
      const e = es[i]!;
      const m = this.members[i]!;
      const f = this.flocks[m.flock]!;
      e.px = e.x;
      e.py = e.y;
      const fa = f.angle + f.spin * t;
      const fd = f.dist + Math.sin(t * 0.4 + m.flock) * 26;
      const wob = t * (0.9 + m.phase * 0.6) + m.phase * 40;
      e.x = this.cx + Math.cos(fa) * fd * 1.25 + m.ox + Math.cos(wob) * 7;
      e.y = this.cy + Math.sin(fa) * fd * 0.72 + m.oy + Math.sin(wob * 1.3) * 5;
      e.vx = (e.x - e.px) / DT;
      e.vy = (e.y - e.py) / DT;
      e.facing = me.x >= e.x ? 1 : -1;
      if (e.flashT > 0) e.flashT = Math.max(0, e.flashT - DT);

      // 동작: 대부분 걷고, 일부는 전조 → 공격을 되풀이한다
      const cyc = (t + m.phase * 6) % 6;
      let anim = e.anim;
      let animStart = 0;
      if (m.mode < 0.3) {
        if (cyc < 4.4) anim = 'walk';
        else if (cyc < 5.1) {
          anim = 'windup';
          animStart = 4.4;
        } else if (cyc < 5.45) {
          anim = 'attack';
          animStart = 5.1;
        } else {
          anim = 'idle';
          animStart = 5.45;
        }
      } else if (m.mode < 0.4) {
        anim = 'idle';
      } else if (m.mode > 0.96) {
        // 다시 태어나는 닭
        const sc = (t + m.phase * 8) % 8;
        if (sc < 0.55) {
          anim = 'spawn';
          e.spawnT = 0.55 - sc;
        } else {
          anim = 'walk';
          e.spawnT = 0;
          animStart = 0.55;
        }
        e.animT = sc - animStart;
        e.anim = anim;
        continue;
      } else {
        anim = e.flying ? 'fly' : 'walk';
      }
      // 맞는 닭
      if (m.mode > 0.5 && m.mode < 0.62) {
        const hc = (t + m.phase * 2.4) % 2.4;
        if (hc < DT) e.flashT = 0.1;
        if (hc < 0.2) {
          anim = 'hurt';
          animStart = cyc - hc;
        }
      }
      // 울음닭
      if (e.def === DEMO_ENEMIES.crower || (e.leader && m.flock % 5 === 1)) {
        const cc = (t + m.phase * 7) % 7;
        if (cc > 2) {
          e.crow = (cc - 2) / 5;
          anim = 'crow';
          animStart = cyc - (cc - 2);
        } else {
          e.crow = 0;
        }
      }
      // 상태 이상
      if (m.mode > 0.7 && m.mode < 0.82) {
        const id = STATUS_IDS[Math.floor(m.phase * STATUS_IDS.length)]!;
        e.statuses[id] = { t: 2, power: 1, stacks: 1 + Math.floor(m.phase * 3), by: 0 };
        if (m.mode > 0.78) e.statuses[STATUS_IDS[(Math.floor(m.phase * 8) + 3) % 8]!] = { t: 2, power: 1, stacks: 1, by: 0 };
        if (id === 'stun' || id === 'freeze') anim = 'stun';
      }
      if (anim !== e.anim) {
        e.anim = anim;
      }
      e.animT = anim === 'walk' || anim === 'fly' ? t + m.phase * 3 : Math.max(0, cyc - animStart);
    }
    const boss = this.bossEnemy;
    if (boss) {
      boss.px = boss.x;
      boss.py = boss.y;
      boss.x = this.cx + 250 + Math.sin(t * 0.3) * 60;
      boss.y = this.cy - 150 + Math.cos(t * 0.23) * 30;
      boss.facing = me.x >= boss.x ? 1 : -1;
      const bc = t % 10;
      if (bc < 4) {
        boss.anim = 'walk';
        boss.animT = t;
        boss.crow = 0;
      } else if (bc < 5) {
        boss.anim = 'windup';
        boss.animT = bc - 4;
      } else if (bc < 5.5) {
        boss.anim = 'attack';
        boss.animT = bc - 5;
      } else if (bc < 9) {
        boss.anim = 'crow';
        boss.animT = bc - 5.5;
        boss.crow = (bc - 5.5) / 3.5;
      } else {
        boss.anim = 'idle';
        boss.animT = bc - 9;
        boss.crow = 0;
      }
      const hc = t % 1.3;
      boss.flashT = hc < 0.1 ? 0.1 - hc : 0;
    }

    // 탄
    const ps = this.projectiles;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i]!;
      const s = this.shots[i]!;
      s.life += DT;
      if (s.life < 0) {
        p.dead = true;
        continue;
      }
      if (p.dead || s.life >= s.max) {
        p.dead = false;
        this.fire(i);
        continue;
      }
      p.px = p.x;
      p.py = p.y;
      p.age += DT;
      p.life = s.max - s.life;
      if (p.team === 1 && THEIRS[s.kind]!.lob) {
        const k = s.life / s.max;
        p.x = s.lobFrom.x + (p.tx - s.lobFrom.x) * k;
        p.y = s.lobFrom.y + (p.ty - s.lobFrom.y) * k;
        p.z = Math.sin(k * Math.PI) * 90;
      } else {
        p.x += p.vx * DT;
        p.y += p.vy * DT;
      }
    }

    // 장판: 전조 → 활성 → 사라짐 → 다른 자리에서 다시
    for (let j = 0; j < this.zones.length; j++) {
      const z = this.zones[j]!;
      const slot = this.slots[j]!;
      const period = 4.2;
      const local = t + slot.offset;
      const cycle = Math.floor(local / period);
      if (cfg.scene === 'zones') {
        if (slot.cycle < 0) {
          slot.cycle = 0;
          this.placeZone(j, 0);
        }
        if (cfg.zphase === 'tele') {
          z.age = z.delay * (0.25 + 0.6 * ((j % 5) / 4));
          z.pulse = 0;
        } else if (cfg.zphase === 'on') {
          z.age = z.delay + 0.6 + (t % 1) * 0.001;
          z.pulse = z.duration === 0 ? 0.7 : 0;
        } else {
          const c = (t + (j % 5) * 0.12) % 4.4;
          z.age = c;
          z.pulse = c >= z.delay ? Math.max(0, 1 - (c - z.delay) * 4) : 0;
          z.dead = z.duration === 0 ? c > z.delay + 0.25 : c > z.delay + z.duration;
        }
        continue;
      }
      if (cycle !== slot.cycle) {
        slot.cycle = cycle;
        this.placeZone(j, cycle);
      }
      const c = local - cycle * period;
      z.age = c;
      const end = z.duration === 0 ? z.delay + 0.25 : z.delay + z.duration;
      z.dead = c > end;
      z.pulse = c >= z.delay ? Math.max(0, 1 - (c - z.delay) * 4) : 0;
    }

    // 줍는 것: 몇 개는 밤손님에게 끌려온다
    for (let i = 0; i < this.pickups.length; i++) {
      const p = this.pickups[i]!;
      p.age += DT;
      p.px = p.x;
      p.py = p.y;
      if (p.kind === 'xp' && i % 11 === 3) {
        const dx = me.x - p.x;
        const dy = me.y - p.y;
        const d = Math.hypot(dx, dy);
        if (d < 150 && d > 14) {
          p.towardId = 0;
          p.x += (dx / d) * 260 * DT;
          p.y += (dy / d) * 260 * DT;
        } else if (d <= 14) {
          const a = this.rnd(i + this.tick) * TAU;
          p.x = this.cx + Math.cos(a) * 330;
          p.y = this.cy + Math.sin(a) * 230;
          p.px = p.x;
          p.py = p.y;
          p.age = 0;
          p.towardId = -1;
        }
      }
    }

    // 아군: 자리를 지키는 것은 제자리에, 나머지는 밤손님 곁을 돈다
    for (let i = 0; i < this.allies.length; i++) {
      const a = this.allies[i]!;
      a.px = a.x;
      a.py = a.y;
      if (ALLY_FIXED.has(a.defId)) {
        a.x = this.cx + (a.defId === 'heosuabi' ? 170 : -210);
        a.y = this.cy + (a.defId === 'heosuabi' ? 150 : 95);
      } else {
        const ang = t * (1.4 - i * 0.13) + i * 2;
        a.x = me.x + Math.cos(ang) * (44 + i * 12);
        a.y = me.y + Math.sin(ang) * (30 + i * 8);
      }
      a.vx = (a.x - a.px) / DT;
      a.vy = (a.y - a.py) / DT;
      if (Math.abs(a.vx) > 2) a.facing = a.vx >= 0 ? 1 : -1;
      const ac = (t + i * 0.37) % 1.8;
      a.anim = ac < 0.2 ? 'attack' : 'idle';
      a.animT = ac < 0.2 ? ac : ac - 0.2;
    }

    // 소품: 가끔 하나가 맞아 흔들린다
    if (this.props.length > 0) {
      const hit = this.props[Math.floor(t / 2.5) % this.props.length]!;
      const hc = t % 2.5;
      for (const p of this.props) p.shake = 0;
      hit.shake = hc < 0.35 ? 1 - hc / 0.35 : 0;
    }
  }

  /**
   * 줄 세워 보기: 이음매(발 높이, 손 자리, 뒤집기, 그림자, 겹침 순서)를 한 화면에서 살핀다.
   * 위에서부터 소품 · 탄 두 줄 · 닭 두 줄(동작이 하나씩 다르다) · 밤손님 여덟 · 아군 여덟 · 줍는 것 · 소품.
   */
  private stepCast(): void {
    const t = this.time;
    const ANIMS: Anim[] = ['walk', 'idle', 'windup', 'attack', 'crow', 'stun', 'hurt', 'walk'];
    const ps = this.players;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i]!;
      p.px = p.x;
      p.py = p.y;
      p.x = this.cx - 490 + i * 140;
      p.y = this.cy + 44;
      p.aimDist = 0;
      p.vx = 0;
      p.vy = 0;
      // 여덟 방향을 한꺼번에 보고, 천천히 한 바퀴 돈다
      p.aim = ((i / ps.length) * TAU + t * 0.5) % TAU;
      p.facing = Math.cos(p.aim) >= 0 ? 1 : -1;
      p.input.aim = p.aim;
      p.moveAmt = i % 2;
      p.recoil = Math.max(0, 1 - ((t * 2 + i * 0.3) % 1) * 3);
      p.weapon.charge = (t * 0.7 + i * 0.2) % 1;
      p.downed = false;
      p.dashT = i === 5 && t % 3 < 0.2 ? 0.2 - (t % 3) : 0;
      p.hurtT = i === 3 && t % 2.5 < 0.3 ? 1 - (t % 2.5) / 0.3 : 0;
      p.iframes = 0;
      p.shield = i === 1 ? 20 : 0;
    }
    const es = this.enemies;
    for (let i = 0; i < es.length; i++) {
      const e = es[i]!;
      const row = i < LINEUP.length ? 0 : 1;
      const col = i % LINEUP.length;
      e.px = e.x;
      e.py = e.y;
      e.x = this.cx - 525 + col * 70;
      e.y = this.cy + (row === 0 ? -118 : -40) - e.radius * 0.45;
      const anim = ANIMS[(col + row * 3) % ANIMS.length]!;
      const cyc = (t + col * 0.21) % 2.4;
      e.anim = e.flying && (anim === 'walk' || anim === 'idle') ? 'fly' : anim;
      e.animT = anim === 'walk' || anim === 'idle' ? t + col : cyc;
      e.crow = anim === 'crow' ? Math.min(1, cyc / 2.4) : 0;
      e.flashT = anim === 'hurt' && cyc < 0.12 ? 0.1 : 0;
    }
    for (let i = 0; i < this.allies.length; i++) {
      const a = this.allies[i]!;
      a.px = a.x;
      a.py = a.y;
      a.x = this.cx - 490 + i * 140;
      a.y = this.cy + 122;
      a.vx = i % 2 ? 60 : 0;
      a.vy = 0;
      a.facing = i % 3 === 2 ? -1 : 1;
      const ac = (t + i * 0.37) % 1.8;
      a.anim = ac < 0.2 ? 'attack' : 'idle';
      a.animT = ac < 0.2 ? ac : ac - 0.2;
    }
    const sh = this.projectiles;
    for (let i = 0; i < sh.length; i++) {
      const p = sh[i]!;
      p.px = p.x;
      p.py = p.y;
      p.age += DT;
      p.x += p.vx * DT;
      // 화면 끝에서 반대쪽으로 넘어간다 (꼬리가 끊기지 않게 새 탄으로 친다)
      if (p.x > this.cx + 630 || p.x < this.cx - 630) {
        p.x = p.x > this.cx ? this.cx - 630 : this.cx + 630;
        p.px = p.x;
        p.id = this.nextId++;
        p.age = 0;
      }
    }
    for (const p of this.pickups) {
      p.age += DT;
      p.px = p.x;
      p.py = p.y;
    }
    if (this.props.length > 0) {
      const hit = this.props[Math.floor(t / 2.5) % this.props.length]!;
      const hc = t % 2.5;
      for (const p of this.props) p.shake = 0;
      hit.shake = hc < 0.35 ? 1 - hc / 0.35 : 0;
    }
  }

  localPlayer(): Player {
    return this.players[0]!;
  }
  getEnemy(id: number): Enemy | null {
    return this.enemies.find((e) => e.id === id) ?? null;
  }
  getPlayer(slot: number): Player | null {
    return this.players[slot] ?? null;
  }
  enemiesInCircle(x: number, y: number, r: number, out: Enemy[] = []): Enemy[] {
    out.length = 0;
    for (const e of this.enemies) if (Math.hypot(e.x - x, e.y - y) <= r + e.radius) out.push(e);
    return out;
  }
  nearestEnemy(x: number, y: number, maxDist = Infinity): Enemy | null {
    let best: Enemy | null = null;
    let bd = maxDist;
    for (const e of this.enemies) {
      const d = Math.hypot(e.x - x, e.y - y);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }
  blocked(): boolean {
    return false;
  }
}
