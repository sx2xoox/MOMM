/**
 * 콘텐츠 등록소.
 *
 * 콘텐츠 파일은 defineXxx({...}) 를 부르기만 하면 된다. src/content 아래 어디든 파일을 두면
 * src/content/index.ts 가 자동으로 읽어 들인다 — 목록 파일을 고칠 필요가 없다.
 *
 * 주의: 모듈 최상단에서 Registry.get 을 부르지 말 것(파일 읽는 순서에 기대게 된다). 조회는 함수 안에서.
 */
import type {
  AchievementDef,
  AffixDef,
  AllyDef,
  BiomeDef,
  BossDef,
  CardDef,
  CharacterDef,
  EnemyDef,
  EventDef,
  LoreDef,
  MetaUpgradeDef,
  MutatorDef,
  ProjectileDef,
  PropDef,
  SetDef,
  SkillDef,
  StoryDef,
  WeaponDef,
} from './types';
import { devWarn } from './dev';

export interface Registry<T extends { id: string }> {
  readonly kind: string;
  define(def: T): T;
  /** 없으면 던진다 */
  get(id: string): T;
  find(id: string): T | undefined;
  has(id: string): boolean;
  all(): T[];
  ids(): string[];
}

const strictDuplicates = (): boolean => {
  try {
    return import.meta.env?.MODE === 'test';
  } catch {
    return false;
  }
};

/**
 * 처음 읽어 들이는 한 덩어리(같은 동기 실행) 안인가. 개발 중 파일을 고쳐 다시 읽을 때(HMR)는 같은 id 를 다시 부르는 것이
 * 정상이라, 겹침 경고는 처음 덩어리에서만 낸다.
 */
let firstLoad = true;
let firstLoadArmed = false;
function inFirstLoad(): boolean {
  if (!firstLoadArmed) {
    firstLoadArmed = true;
    queueMicrotask(() => {
      firstLoad = false;
    });
  }
  return firstLoad;
}

function makeRegistry<T extends { id: string }>(kind: string): Registry<T> {
  const map = new Map<string, T>();
  return {
    kind,
    define(def) {
      if (!def.id || !/^[a-z][a-zA-Z0-9_.-]*$/.test(def.id)) {
        throw new Error(`[${kind}] id 는 영문 소문자로 시작하는 이름이어야 한다: "${def.id}"`);
      }
      const first = inFirstLoad();
      if (map.has(def.id)) {
        if (strictDuplicates()) throw new Error(`[${kind}] id 가 겹친다: ${def.id}`);
        // 개발판: 처음 읽어 들일 때 겹치면 뒤의 것이 앞의 것을 덮는다는 것을 알린다
        if (first && map.get(def.id) !== def) devWarn(`dup:${kind}:${def.id}`, `[${kind}] id 가 겹친다: ${def.id} (뒤에 읽힌 것이 앞의 것을 덮는다)`);
      }
      map.set(def.id, def);
      return def;
    },
    get(id) {
      const d = map.get(id);
      if (!d) throw new Error(`[${kind}] 그런 것은 없다: ${id}`);
      return d;
    },
    find: (id) => map.get(id),
    has: (id) => map.has(id),
    all: () => [...map.values()],
    ids: () => [...map.keys()],
  };
}

export const Projectiles = makeRegistry<ProjectileDef>('projectile');
export const Weapons = makeRegistry<WeaponDef>('weapon');
export const Skills = makeRegistry<SkillDef>('skill');
export const Cards = makeRegistry<CardDef>('card');
export const Sets = makeRegistry<SetDef>('set');
export const Allies = makeRegistry<AllyDef>('ally');
export const Characters = makeRegistry<CharacterDef>('character');
export const Enemies = makeRegistry<EnemyDef>('enemy');
export const Affixes = makeRegistry<AffixDef>('affix');
export const Bosses = makeRegistry<BossDef>('boss');
export const Props = makeRegistry<PropDef>('prop');
export const Biomes = makeRegistry<BiomeDef>('biome');
export const Events = makeRegistry<EventDef>('event');
export const Stories = makeRegistry<StoryDef>('story');
export const Lores = makeRegistry<LoreDef>('lore');
export const Mutators = makeRegistry<MutatorDef>('mutator');
export const MetaUpgrades = makeRegistry<MetaUpgradeDef>('metaUpgrade');
export const Achievements = makeRegistry<AchievementDef>('achievement');

export const defineProjectile = (d: ProjectileDef): ProjectileDef => Projectiles.define(d);
export const defineWeapon = (d: WeaponDef): WeaponDef => Weapons.define(d);
export const defineSkill = (d: SkillDef): SkillDef => Skills.define(d);
export const defineCard = (d: CardDef): CardDef => Cards.define(d);
export const defineSet = (d: SetDef): SetDef => Sets.define(d);
export const defineAlly = (d: AllyDef): AllyDef => Allies.define(d);
export const defineCharacter = (d: CharacterDef): CharacterDef => Characters.define(d);
export const defineEnemy = (d: EnemyDef): EnemyDef => Enemies.define(d);
export const defineAffix = (d: AffixDef): AffixDef => Affixes.define(d);
export const defineBoss = (d: BossDef): BossDef => Bosses.define(d);
export const defineProp = (d: PropDef): PropDef => Props.define(d);
export const defineBiome = (d: BiomeDef): BiomeDef => Biomes.define(d);
export const defineEvent = (d: EventDef): EventDef => Events.define(d);
export const defineStory = (d: StoryDef): StoryDef => Stories.define(d);
export const defineLore = (d: LoreDef): LoreDef => Lores.define(d);
export const defineMutator = (d: MutatorDef): MutatorDef => Mutators.define(d);
export const defineMetaUpgrade = (d: MetaUpgradeDef): MetaUpgradeDef => MetaUpgrades.define(d);
export const defineAchievement = (d: AchievementDef): AchievementDef => Achievements.define(d);

/** 패 급별 기본 최대 장수 */
export const DEFAULT_MAX_STACKS = { pi: 5, tti: 3, kkut: 2, gwang: 1 } as const;
