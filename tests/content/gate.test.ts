/**
 * 문지기(src/content/_lib/gate.ts)를 시험한다.
 *  1. 안내서 예시(_guide)와 따라 만든 것(_follow)이 문지기를 지난다. 그림이 없는 예시라 리그는 보지 않는다.
 *  2. 검사마다 틀린 정의 하나를 만들어 문지기가 그것을 잡는지 본다. 바탕은 예시 정의이고 한 칸만 바꾼다.
 * 게임 콘텐츠(@/content)는 싣지 않는다.
 */
import { describe, expect, it } from 'vitest';
import { allProblems, checkContent, registeredContent } from '@/content/_lib/gate';
import type { ContentSet, GateEnv, Section } from '@/content/_lib/gate';
import type { AchievementDef, BossDef, CardDef, MetaUpgradeDef, MutatorDef, SkillDef, WeaponDef } from '@/sim/types';
import { gateEnv } from './_gate';

import.meta.glob(['./_guide/**/*.ts', './_follow/**/*.ts'], { eager: true });
const SOURCES = import.meta.glob(['./_guide/**/*.ts', './_follow/**/*.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

import ach from './_guide/achievements/ach-bangadak';
import ally from './_guide/allies/dalttokki';
import boss from './_guide/bosses/kkokkodaegam';
import card from './_guide/cards/mo';
import character from './_guide/characters/gosumdochi';
import lore from './_guide/lore/lo-bangadak';
import mutator from './_guide/mutators/baegopeun';
import prop from './_guide/props/jangjakdeomi';
import skill from './_guide/skills/seokjeon';
import upgrade from './_guide/upgrades/jangdokdae';
import weapon from './_guide/weapons/gakgung';

/** 예시가 쓰는 그림 이름을 있다고 치는 환경 (예시의 리그는 그려 두지 않았다) */
const ENV: GateEnv = gateEnv({
  rigs: {
    allies: new Set([ally.rig]),
    creatures: new Set([character.rig]),
    weapons: new Set(['gakgung', 'dolpalmae', 'hwaseung']),
    props: new Set([prop.rig]),
    bosses: new Set(['ogol']),
  },
});

/** 한 종류 하나만 검사하고 그 절의 문제를 돌려준다 */
function only(section: Section, set: Partial<ContentSet>, env: GateEnv = ENV): string[] {
  return checkContent(set, env)[section];
}

describe('예시가 문지기를 지난다', () => {
  it('_guide 와 _follow 의 정의 전부 (소스 검사 포함)', () => {
    // 안내서는 패 하나(모)로 연장 둘(각궁 · 돌팔매)의 각성을 보인다. 게임에서는 막는 일이라 여기서만 받는다
    const report = checkContent(registeredContent(), gateEnv({ rigs: undefined, sources: SOURCES, sharedKeys: true }));
    const problems = allProblems(report);
    expect(problems, problems.join('\n')).toEqual([]);
  });

  it('바탕 정의는 그 절에 문제가 없다', () => {
    expect(only('패', { cards: [card] })).toEqual([]);
    expect(only('연장', { weapons: [weapon] })).toEqual([]);
    expect(only('재주', { skills: [skill] })).toEqual([]);
    expect(only('아군', { allies: [ally] })).toEqual([]);
    expect(only('밤손님', { characters: [character] })).toEqual([]);
    expect(only('우두머리', { bosses: [boss] })).toEqual([]);
    expect(only('소품', { props: [prop] })).toEqual([]);
    expect(only('굴', { mutators: [mutator], upgrades: [upgrade], achievements: [ach] })).toEqual([]);
    expect(only('이야기', { lores: [lore] })).toEqual([]);
  });
});

describe('새 검사: 틀린 정의를 잡는다', () => {
  it('살림의 perk 는 엔진의 특전 이름이다 (뒤에 :n 이 붙어도 된다)', () => {
    const named = (perk: string): MetaUpgradeDef => ({ ...upgrade, id: `guide-perk-${perk.length}`, perk });
    const env = { ...ENV, perks: ['startCard', 'actHeal'] };
    expect(only('굴', { upgrades: [named('startCard')] }, env)).toEqual([]);
    expect(only('굴', { upgrades: [named('actHeal:2')] }, env)).toEqual([]);
    expect(only('굴', { upgrades: [named('startCards')] }, env).join('\n')).toContain('엔진이 모르는 특전');
    expect(only('굴', { upgrades: [named('actHeal:n')] }, env).join('\n')).toContain('꼴이어야 한다');
    expect(only('굴', { upgrades: [named('actHeal:0')] }, env).join('\n')).toContain('1 이상');
  });

  it('변덕이 쓰는 깃발은 RUN_FLAGS 에 있다 (돌려 보고, 소스도 본다)', () => {
    const env = { ...ENV, flags: ['fewerChoices'] };
    const writes: MutatorDef = {
      ...mutator,
      apply(mods) {
        mods.flags.fewerChoices = true;
      },
    };
    expect(only('굴', { mutators: [writes] }, env)).toEqual([]);
    const typo: MutatorDef = {
      ...mutator,
      apply(mods) {
        mods.flags['fewerChoice'] = true;
      },
    };
    expect(only('굴', { mutators: [typo] }, env).join('\n')).toContain('깃발 "fewerChoice"');
    // 갈래 안에 숨어 실제로는 돌지 않아도 소스에 적혀 있으면 잡는다
    const hidden: MutatorDef = {
      ...mutator,
      apply(mods) {
        if (mods.enemyHp < 0) mods.flags.noSuchFlag = true;
      },
    };
    expect(only('굴', { mutators: [hidden] }, env).join('\n')).toContain('깃발 "noSuchFlag"');
  });

  it('연장의 sound 와 소스의 fx("sfx") 소리는 등록된 소리다', () => {
    const env = { ...ENV, sound: (n: string) => n === 'shot' };
    expect(only('연장', { weapons: [{ ...weapon, sound: 'shot' }] }, env)).toEqual([]);
    expect(only('연장', { weapons: [{ ...weapon, sound: 'shoot' }] }, env).join('\n')).toContain('sound "shoot" 은(는) 없는 소리다');
    const src = { '/src/content/skills/x.ts': "ctx.fx('sfx', 0, 0, { str: 'gongg' });\nctx.fx('sfx', 0, 0, { str: 'shot' });" };
    const got = only('소스', {}, { ...env, sources: src });
    expect(got).toEqual(['[skills/x.ts:1] sfx 가 부른 소리 "gongg" 이(가) 없다 (src/audio/sounds 의 이름)']);
  });

  it('우두머리 인장은 표제 글꼴에 든 한글 한 음절이다', () => {
    const sealed = (seal: string): BossDef => ({ ...boss, bar: { ...boss.bar, seal } });
    expect(only('우두머리', { bosses: [sealed('장')] })).toEqual([]);
    expect(only('우두머리', { bosses: [sealed('曉')] }).join('\n')).toContain('한글 한 음절');
    expect(only('우두머리', { bosses: [sealed('ㄱ')] }).join('\n')).toContain('한글 한 음절');
    expect(only('우두머리', { bosses: [sealed('새벽')] }).join('\n')).toContain('한 글자');
    const thin = { ...ENV, displayGlyph: (ch: string) => ch !== '똠' };
    expect(only('우두머리', { bosses: [sealed('똠')] }, thin).join('\n')).toContain('표제 글꼴에 없다');
  });

  it('아군 rig 는 src/render/rigs/allies 에 있는 그림이다 (밤손님 · 연장 · 소품 · 덧그림도)', () => {
    expect(only('아군', { allies: [{ ...ally, rig: 'nope' }] }).join('\n')).toContain('src/render/rigs/allies/ 에 없는 그림');
    expect(only('밤손님', { characters: [{ ...character, rig: 'nope' }] }).join('\n')).toContain('rigs/creatures/');
    expect(only('연장', { weapons: [{ ...weapon, held: 'nope' }] }).join('\n')).toContain('rigs/weapons/');
    expect(only('소품', { props: [{ ...prop, rig: 'nope' }] }).join('\n')).toContain('rigs/props/');
    expect(only('우두머리', { bosses: [{ ...boss, overlay: 'ogol' }] })).toEqual([]);
    expect(only('우두머리', { bosses: [{ ...boss, overlay: 'nope' }] }).join('\n')).toContain('rigs/bosses/');
    // 실제 폴더를 읽은 이름: 지금 있는 아군 그림
    expect(gateEnv().rigs?.allies?.has('heosuabi')).toBe(true);
  });

  it('밤손님의 칭호는 셋이고 14자까지다', () => {
    const titled = (titles: string[]): typeof character => ({ ...character, titles: titles.map((ko) => ({ ko })) }) as typeof character;
    expect(only('밤손님', { characters: [titled(['밤길 단골', '장터 고수', '첫닭 사냥꾼'])] })).toEqual([]);
    expect(only('밤손님', { characters: [titled(['한 줄', '두 줄'])] }).join('\n')).toContain('3줄');
    expect(only('밤손님', { characters: [titled(['밤길 단골', '장터 고수', '열다섯 자가 넘는 아주 긴 칭호다'])] }).join('\n')).toContain('titles[2]');
  });

  it('업적 · 도감의 카운터는 누군가 올리는 이름이다', () => {
    const goal = (counter: string): AchievementDef => ({ ...ach, goal: { counter, gte: 1 } });
    expect(only('굴', { achievements: [goal('crowCuts'), goal('max:depthWon'), goal('boss:guide-kkokkodaegam')] })).toEqual([]);
    expect(only('굴', { achievements: [goal('crowCut')] }).join('\n')).toContain('아무도 올리지 않는다');
    expect(only('굴', { achievements: [goal('kill:nope')] }).join('\n')).toContain('"nope" 이(가) 없다');
    expect(only('굴', { achievements: [goal('lostTo:guide-kkokkodaegam')] })).toEqual([]);
    // 콘텐츠가 ctx.count 로 올리는 이름은 받는다
    const raised = { ...ENV, sources: { '/src/content/cards/x.ts': "ctx.count('moonCalls');" } };
    expect(checkContent({ achievements: [goal('moonCalls')] }, raised)['굴']).toEqual([]);
    expect(only('이야기', { lores: [{ ...lore, when: { counter: 'kils', gte: 3 } }] }).join('\n')).toContain('when.counter');
  });

  it('각성 열쇠: 있는 패, 고르기에 나오는 패', () => {
    const keyed = (id: string, requires: string): WeaponDef => ({ ...weapon, id, awaken: { ...weapon.awaken!, requires } });
    expect(only('연장', { weapons: [keyed('guide-a', 'nope')] }).join('\n')).toContain('awaken.requires 가 가리키는 card "nope"');
    const special: CardDef = { ...card, id: 'guide-special', special: true };
    expect(only('연장', { weapons: [keyed('guide-a', 'guide-special')], cards: [special] }).join('\n')).toContain('special');
    const skillKey: SkillDef = { ...skill, awaken: { ...(skill.awaken ?? { name: { ko: '각성' }, desc: { ko: '세진다.' } }), requires: 'guide-mo' } };
    expect(only('재주', { skills: [skillKey] })).toEqual([]);
  });

  it('모으는 연장: chargeTimeAt(1, false) 는 chargeTime 과 같다', () => {
    const w: WeaponDef = { ...weapon, mode: 'charge', chargeTime: 1, chargeTimeAt: (lv) => 1.2 - 0.05 * lv };
    expect(only('연장', { weapons: [w] }).join('\n')).toContain('chargeTimeAt(1, false)');
  });

  it('소스: 연출 이름, import 하는 곳', () => {
    const src = {
      '/src/content/skills/x.ts': [
        "import { P } from '@/render/palette';",
        "import type { IconSpec } from '@/render/look';",
        "import { drawChicken } from '@/render/rigs/chicken';",
        "import { audio } from '@/audio';",
        "ctx.fx('ring', 0, 0, {});",
        "ctx.fx('rign', 0, 0, {});",
      ].join('\n'),
    };
    const got = only('소스', {}, { ...ENV, sources: src });
    expect(got).toEqual([
      '[skills/x.ts:6] 연출 "rign" 이(가) 없다 (CORE_FX 나 src/render/fx 에 등록된 이름)',
      '[skills/x.ts:3] "@/render/rigs/chicken" 을(를) import 한다 (콘텐츠는 @/sim/registry · @/sim/types · @/core · @/content · @/render/palette, 타입만 @/render/look)',
      '[skills/x.ts:4] "@/audio" 을(를) import 한다 (콘텐츠는 @/sim/registry · @/sim/types · @/core · @/content · @/render/palette, 타입만 @/render/look)',
    ]);
  });
});

describe('있던 검사: 틀린 정의를 잡는다', () => {
  it('글 길이 · 쓰지 않는 말 · 이모지', () => {
    expect(only('패', { cards: [{ ...card, name: { ko: '열한 글자가 넘는 이름' } }] }).join('\n')).toContain('최대 10자');
    expect(only('패', { cards: [{ ...card, desc: { ko: '스킬이 세진다.' } }] }).join('\n')).toContain('쓰지 않는 말 "스킬"');
    expect(only('패', { cards: [{ ...card, desc: { ko: '불이 붙는다 🔥' } }] }).join('\n')).toContain('이모지');
  });

  it('업적 unlock · 소스의 proj · spawn · summon id', () => {
    expect(only('패', { cards: [{ ...card, unlock: 'nope' }] }).join('\n')).toContain('unlock 가 가리키는 achievement "nope"');
    const src = { '/src/content/x.ts': "ctx.shoot(e, { proj: 'eb.nope' });\nctx.spawn('nope', 0, 0);\nctx.summon('nope', 0, 0);" };
    const got = only('소스', {}, { ...ENV, sources: src });
    expect(got.length).toBe(3);
    expect(got[0]).toContain('탄 "eb.nope"');
  });

  it('닭의 공격 전조와 우두머리의 거리', () => {
    const near = { ...boss, phases: boss.phases.map((p) => ({ ...p, patterns: p.patterns.map((pt) => ({ ...pt, range: [0, 300] as [number, number] })) })) };
    expect(only('우두머리', { bosses: [near] }).join('\n')).toContain('쓸 무늬가 없다');
  });
});

describe('빠져나가던 것: 도우미 검증에서 찾은 틈', () => {
  it('변덕이 mods.flags 를 통째로 바꿔 끼워도 깃발 이름을 본다', () => {
    const env = { ...ENV, flags: ['fewerChoices'] };
    const swapped: MutatorDef = {
      ...mutator,
      apply(mods) {
        mods.flags = { ...mods.flags, noSuchFlag: true };
      },
    };
    expect(only('굴', { mutators: [swapped] }, env).join('\n')).toContain('깃발 "noSuchFlag"');
    const assigned: MutatorDef = {
      ...mutator,
      apply(mods) {
        Object.assign(mods.flags, { otherFlag: true });
      },
    };
    expect(only('굴', { mutators: [assigned] }, env).join('\n')).toContain('깃발 "otherFlag"');
  });

  it('상수에 담아 넘긴 탄 · 닭 · 아군 · 소리 이름도 본다', () => {
    const env = { ...ENV, sound: (n: string) => n === 'shot' };
    const src = {
      '/src/content/skills/x.ts': [
        "const SHOT = 'p.nope';",
        "const KIN = 'nochicken';",
        "const PAL = 'noally';",
        "const BOOM = 'boomx';",
        'ctx.shoot({ proj: SHOT, angle: 0, speed: 1, damage: 0 });',
        'ctx.summonFlock([{ enemy: KIN, count: 1 }]);',
        'ctx.summon(PAL, 0, 0);',
        "ctx.fx('sfx', Math.cos(a), Math.sin(a), { str: BOOM });",
        "const LIST = ['guide-p.sal', 'eb.nope2'];",
      ].join('\n'),
    };
    const got = only('소스', {}, { ...env, sources: src }).join('\n');
    expect(got).toContain('"p.nope"');
    expect(got).toContain('"nochicken"');
    expect(got).toContain('"noally"');
    expect(got).toContain('"boomx"');
    expect(got).toContain('"eb.nope2"');
    expect(got).not.toContain('guide-p.sal');
  });

  it('소리 이름 앞에 괄호가 있어도 str 을 찾는다', () => {
    const env = { ...ENV, sound: (n: string) => n === 'shot' };
    const src = { '/src/content/skills/x.ts': "ctx.fx('sfx', Math.cos(a) * 10, 0, { str: 'shot' });" };
    expect(only('소스', {}, { ...env, sources: src })).toEqual([]);
  });

  it('함수 안의 글도 길이를 본다 (대사 34자 · 그 밖 40자)', () => {
    const long = '가'.repeat(35);
    const src = {
      '/src/content/bosses/x.ts': `ctx.bark({ ko: '${long}' });\nconst t = { ko: '${'나'.repeat(41)}' };\nconst ok = { ko: '${'다'.repeat(40)}' };`,
    };
    const got = only('소스', {}, { ...ENV, sources: src });
    expect(got.length).toBe(2);
    expect(got[0]).toContain('35자');
    expect(got[1]).toContain('41자');
  });

  it('글 안의 줄바꿈 · 탭은 받지 않는다 (정의와 소스 둘 다)', () => {
    expect(only('패', { cards: [{ ...card, name: { ko: '두\n줄' } }] }).join('\n')).toContain('줄바꿈');
    expect(only('패', { cards: [{ ...card, desc: { ko: '탭이\t있다.' } }] }).join('\n')).toContain('줄바꿈');
    const src = { '/src/content/cards/x.ts': "ctx.say({ ko: '한 줄\\n두 줄' });" };
    expect(only('소스', {}, { ...ENV, sources: src }).join('\n')).toContain('줄바꿈');
  });

  it('엔진 속(@/sim/internal 같은 것)은 import 하지 못한다', () => {
    const src = {
      '/src/content/cards/x.ts': [
        "import { defineCard } from '@/sim/registry';",
        "import type { Enemy } from '@/sim/types';",
        "import { damageEnemy } from '@/sim/damage';",
        "import type { SimEnemy } from '@/sim/internal';",
      ].join('\n'),
    };
    const got = only('소스', {}, { ...ENV, sources: src });
    expect(got.length).toBe(2);
    expect(got[0]).toContain('@/sim/damage');
    expect(got[1]).toContain('@/sim/internal');
  });

  it('각성 열쇠 패 하나는 연장 하나 · 재주 하나까지만 (cards.md §16)', () => {
    const keyed = (id: string): WeaponDef => ({ ...weapon, id, awaken: { ...weapon.awaken!, requires: 'guide-mo' } });
    const got = only('연장', { weapons: [keyed('guide-a'), keyed('guide-b')] }).join('\n');
    expect(got).toContain('guide-a');
    expect(got).toContain('열쇠');
    const sk = (id: string): SkillDef => ({ ...skill, id, awaken: { name: { ko: '각성' }, desc: { ko: '세진다.' }, requires: 'guide-mo' } });
    expect(only('재주', { skills: [sk('guide-s1'), sk('guide-s2')] }).join('\n')).toContain('열쇠');
    // 연장 하나와 재주 하나가 함께 쓰는 것은 된다
    expect(checkContent({ weapons: [keyed('guide-a')], skills: [sk('guide-s1')] }, ENV)['연장']).toEqual([]);
    // 예시처럼 일부러 함께 쓰면 끌 수 있다
    expect(only('연장', { weapons: [keyed('guide-a'), keyed('guide-b')] }, { ...ENV, sharedKeys: true })).toEqual([]);
  });

  it('이미 막던 것도 그대로 막는다: 모르는 특전 · 한자 · 두 음절 인장 · 빈 그림 이름 · 긴 이름 · 없는 열쇠', () => {
    const env = { ...ENV, perks: ['startCard'] };
    expect(only('굴', { upgrades: [{ ...upgrade, perk: 'startCrad' }] }, env).join('\n')).toContain('모르는 특전');
    expect(only('우두머리', { bosses: [{ ...boss, bar: { ...boss.bar, seal: '鷄' } }] }).join('\n')).toContain('한글 한 음절');
    expect(only('우두머리', { bosses: [{ ...boss, bar: { ...boss.bar, seal: '새벽' } }] }).join('\n')).toContain('한 글자');
    expect(only('아군', { allies: [{ ...ally, rig: '' }] }).join('\n')).toContain('rig 가 없다');
    expect(only('연장', { weapons: [{ ...weapon, name: { ko: '아주 길고 긴 연장의 이름' } }] }).join('\n')).toContain('최대 10자');
    expect(only('재주', { skills: [{ ...skill, awaken: { name: { ko: '각성' }, desc: { ko: '세진다.' }, requires: 'guide-nope' } }] }).join('\n')).toContain('"guide-nope"');
  });
});
