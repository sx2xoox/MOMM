/**
 * 두 시연장(index.html · fx.html)이 함께 쓰는 차림: 주소의 값을 읽고, 게임과 똑같은 문(createGameRenderer)으로
 * 그림 창고·리그·렌더러·연출·HUD 를 잇는다. 임시 그림은 없다 — 여기서 보이는 것이 판 안에서 보이는 것이다.
 */
import { groundNames } from '@/render/ground/index';
import { icons } from '@/render/icons/index';
import { createGameRenderer, type BossBarLayer, type GameRenderer, type GameRenderSettings, type HudRun } from '@/render/index';
import { P } from '@/render/palette';
import { Characters, Skills, Weapons } from '@/sim/registry';
import type { CharacterDef, ObjectiveKind, SkillDef, WeaponDef } from '@/sim/types';
import { DemoWorld, type DemoConfig, type DemoScene } from './world';

export const q = new URLSearchParams(location.search);

export const num = (key: string, fallback: number): number => {
  const v = q.get(key);
  if (v === null || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

export const pick = <T extends string>(key: string, options: readonly T[], fallback: T): T => {
  const v = q.get(key);
  return v !== null && (options as readonly string[]).includes(v) ? (v as T) : fallback;
};

export const GROUND_LABEL: Record<string, string> = { yard: '닭장 마을', alley: '통닭 골목', hatchery: '알무덤', grove: '계림', sunroot: '부상' };
export const OBJECTIVES: readonly ObjectiveKind[] = ['purge', 'survive', 'silence', 'hunt', 'boss'];

export interface SceneDefaults {
  chickens: number;
  bullets: number;
  zones: number;
  pickups: number;
  props: number;
  players: number;
  boss: string;
}

/** 주소의 값으로 장면 설정을 만든다. 빠진 값은 fallback 에서 */
export function readConfig(scene: DemoScene, fallback: SceneDefaults): DemoConfig {
  const zteamRaw = q.get('zteam');
  return {
    ground: pick('ground', groundNames(), 'yard'),
    seed: num('seed', 7),
    // 줄 세워 보기는 한 화면에 꼭 맞는 싸움터에서: 카메라가 가운데에 붙박이고 네 벽이 다 보인다
    w: num('w', scene === 'cast' ? 1112 : 2200),
    h: num('h', scene === 'cast' ? 552 : 1500),
    scene,
    chickens: num('chickens', fallback.chickens),
    bullets: num('bullets', fallback.bullets),
    zones: num('zones', fallback.zones),
    pickups: num('pickups', fallback.pickups),
    props: num('props', fallback.props),
    players: num('players', fallback.players),
    boss: q.get('boss') ?? fallback.boss,
    dawn: q.get('dawn') === 'cycle' ? -1 : num('dawn', 0),
    shape: pick('shape', ['mix', 'circle', 'ring', 'rect', 'cone', 'line'], 'mix'),
    zteam: zteamRaw === '0' ? 0 : zteamRaw === '1' ? 1 : 'mix',
    zphase: pick('zphase', ['cycle', 'tele', 'on'], 'cycle'),
    realEnemies: q.get('content') === '1',
    biome: q.get('biome') ?? '',
    atX: Math.max(-1, Math.min(1, num('atx', 0))),
    atY: Math.max(-1, Math.min(1, num('aty', 0))),
    toolShift: Math.max(0, Math.round(num('tools', 0))),
    chickenScale: Math.max(0.5, Math.min(3, num('cscale', 1))),
  };
}

export function readSettings(): GameRenderSettings {
  return {
    shake: num('shake', 1),
    reduceFlash: q.get('reduce') === '1',
    boldBullets: q.get('bold') === '1',
    damageNumbers: q.get('numbers') !== '0',
    uiScale: num('uiscale', 1),
    showTimer: q.get('timer') === '1',
  };
}

/** 우두머리 체력바가 들어갈 자리를 점선으로만 보여 주는 가짜 (bossslot=1) */
function slotOutline(): BossBarLayer {
  return {
    busy: false,
    draw(g, state, env) {
      const r = env.rect;
      g.strokeStyle = P.paper;
      g.lineWidth = 1.5;
      g.setLineDash([6, 5]);
      g.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
      g.setLineDash([]);
      // 채워야 할 값이 제대로 건너오는지: 체력만큼의 가는 줄
      g.fillStyle = state.skin.ink;
      g.fillRect(r.x + 4, r.y + r.h - 6, (r.w - 8) * state.hpRatio, 2);
    },
    reset() {},
  };
}

export interface Demo {
  game: GameRenderer;
  world: DemoWorld;
  settings: GameRenderSettings;
  cfg: DemoConfig;
}

/**
 * 글꼴 → 콘텐츠(바랐을 때) → 게임 렌더러 → 가짜 싸움터. run 은 HUD 의 낟알 줄에 쓸 값.
 * HUD 칸에 올릴 연장·재주가 등록되어 있지 않으면 도안만 빌려 시연용으로 채운다.
 */
export async function createDemo(canvas: HTMLCanvasElement, cfg: DemoConfig, run: () => HudRun | null): Promise<Demo> {
  if (cfg.realEnemies) await import('@/content/index');

  // HUD 가 쓰는 글꼴을 미리 받아 둔다 (첫 프레임부터 제 글씨로 보이게)
  await Promise.all(
    ["600 16px 'Cheotdak UI'", "700 16px 'Cheotdak Read'", "900 16px 'Cheotdak Display'"].map((f) => document.fonts.load(f, '0섬').catch(() => [])),
  );

  const settings = readSettings();
  const game = createGameRenderer(canvas, {
    settings: () => settings,
    icons,
    run,
    activeKey: () => 'Q',
    ...(q.get('bossslot') === '1' ? { bossBar: slotOutline() } : {}),
  });
  if (q.get('hud') === '0') game.hud.setVisible(false);

  const world = new DemoWorld(cfg);

  const motifs = icons.motifs();
  const motifAt = (i: number): string => motifs[(i * 7 + 3) % Math.max(1, motifs.length)] ?? 'question';
  for (const p of world.players) {
    if (!Weapons.has(p.weapon.defId)) Weapons.define({ id: p.weapon.defId, held: p.weapon.defId, icon: { motif: motifAt(p.slot) } } as unknown as WeaponDef);
    if (!Characters.has(p.charId)) Characters.define({ id: p.charId, rig: p.charId, dash: { time: 0.2 }, active: { icon: { motif: motifAt(5 + p.slot) } } } as unknown as CharacterDef);
  }
  const me = world.players[0]!;
  const skillIds = Skills.ids().slice(0, 3);
  for (let i = skillIds.length; i < 3; i++) {
    const id = `demo.skill${i}`;
    if (!Skills.has(id)) Skills.define({ id, icon: { motif: motifAt(i + 1) } } as unknown as SkillDef);
    skillIds.push(id);
  }
  me.weapon.level = 3;
  me.coins = 37;
  me.skills.push(
    { defId: skillIds[0]!, level: 4, awakened: false, cd: 1.2, maxCd: 3.4 },
    { defId: skillIds[1]!, level: 2, awakened: true, cd: 4.5, maxCd: 7 },
    { defId: skillIds[2]!, level: 1, awakened: false, cd: 0.4, maxCd: 12 },
  );
  me.activeCd = 5;

  // 길목에 들어설 때 게임이 하는 일: 그 길목의 닭을 미리 굽는다
  const looks = [...new Set(world.enemies.map((e) => e.def.look))];
  void game.bank.prewarm(looks);

  return { game, world, settings, cfg };
}
