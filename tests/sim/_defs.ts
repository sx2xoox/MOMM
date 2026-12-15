/**
 * 엔진 시험 전용 콘텐츠. 실제 콘텐츠(src/content)가 바뀌어도 엔진 시험이 흔들리지 않게,
 * 숫자가 단순한 것들을 따로 등록해 쓴다. id 는 전부 't.' 으로 시작한다.
 */
import {
  defineAffix,
  defineAlly,
  defineBiome,
  defineBoss,
  defineCard,
  defineCharacter,
  defineEnemy,
  defineProjectile,
  defineProp,
  defineSet,
  defineSkill,
  defineWeapon,
} from '@/sim/registry';
import { makeTestWorld } from '@/sim/testkit';
import type { TestWorldOpts } from '@/sim/testkit';
import type { ChickenLook } from '@/render/look';
import type { BossCtx, Script } from '@/sim/types';

const LOOK: ChickenLook = { body: 'hen', size: 28, palette: { body: '#c8b79a' } };
const BULLET = { shape: 'orb' as const };
const ICON = { motif: 'test' };
const T = (ko: string): { ko: string } => ({ ko });
const LEVELS = [{ desc: T('둘') }, { desc: T('셋') }, { desc: T('넷') }, { desc: T('다섯') }] as [
  { desc: { ko: string } },
  { desc: { ko: string } },
  { desc: { ko: string } },
  { desc: { ko: string } },
];

/** 시험이 들여다보는 장부: 훅·스크립트가 불린 흔적 */
export const trace = {
  events: [] as string[],
  reset(): void {
    this.events.length = 0;
  },
  count(name: string): number {
    return this.events.filter((e) => e === name).length;
  },
};

// ── 탄 ──────────────────────────────────────────────────────────────────────
defineProjectile({ id: 't.shot', look: BULLET, radius: 4, motion: { kind: 'linear' } });
defineProjectile({ id: 't.plain', look: BULLET, radius: 4 });
defineProjectile({ id: 't.accel', look: BULLET, radius: 4, motion: { kind: 'accel', accel: 600, max: 500 } });
defineProjectile({ id: 't.brake', look: BULLET, radius: 4, motion: { kind: 'accel', accel: -400, min: 50 } });
defineProjectile({ id: 't.curve', look: BULLET, radius: 4, motion: { kind: 'curve', turn: 2 } });
defineProjectile({ id: 't.sine', look: BULLET, radius: 4, motion: { kind: 'sine', amp: 30, freq: 2 } });
defineProjectile({ id: 't.homing', look: BULLET, radius: 4, motion: { kind: 'homing', turn: 8, delay: 0.1, range: 600 } });
defineProjectile({
  id: 't.lob',
  look: BULLET,
  radius: 6,
  motion: { kind: 'lob', airtime: 0.8 },
  onExpire(p, ctx) {
    trace.events.push('lob.land');
    ctx.hitCircle(p.x, p.y, 40, { damage: p.damage, raw: true });
  },
});
defineProjectile({ id: 't.orbit', look: BULLET, radius: 6, motion: { kind: 'orbit', radius: 60, angVel: 4 }, ghost: true, onHit: () => false });
defineProjectile({ id: 't.boomerang', look: BULLET, radius: 6, motion: { kind: 'boomerang', out: 0.4 }, ghost: true, onHit: () => false });
defineProjectile({ id: 't.hang', look: BULLET, radius: 4, motion: { kind: 'hang', hold: 0.3, then: 400 } });
defineProjectile({ id: 't.drag', look: BULLET, radius: 4, motion: { kind: 'drag', drag: 3 } });
defineProjectile({
  id: 't.custom',
  look: BULLET,
  radius: 4,
  update(p) {
    // 반 초 뒤 직각으로 꺾는다
    if (p.age >= 0.5 && p.args[0] !== 1) {
      p.angle += Math.PI / 2;
      p.args[0] = 1;
    }
  },
  onHit() {
    trace.events.push('custom.hit');
  },
  onExpire() {
    trace.events.push('custom.expire');
  },
});
defineProjectile({ id: 't.eb', look: BULLET, radius: 5 });
defineProjectile({
  id: 't.eegg',
  look: { shape: 'egg' },
  radius: 7,
  motion: { kind: 'lob', airtime: 0.6 },
  onExpireEnemy(p, ctx) {
    trace.events.push('eegg.land');
    ctx.hurtPlayersIn(ctx.world.getEnemy(p.ownerId), p.x, p.y, 40, p.damage);
  },
});

// ── 연장 · 재주 · 패 · 족보 · 아군 · 밤손님 ─────────────────────────────────
defineWeapon({
  id: 't.gun',
  name: T('시험총'),
  desc: T('한 발.'),
  element: 'phys',
  icon: ICON,
  held: 'test',
  rate: 4,
  levels: LEVELS,
  awaken: { requires: 't.fire1', name: T('깨어난 총'), desc: T('더 세다.') },
  fire(ctx, ev) {
    trace.events.push('gun.fire');
    ctx.shoot({ proj: 't.shot', angle: ev.angle, speed: 600, damage: ctx.awakened ? 30 : 8 + 2 * ctx.level, range: 480 });
  },
});
defineWeapon({
  id: 't.bow',
  name: T('시험활'),
  desc: T('모아서 쏜다.'),
  element: 'wind',
  icon: ICON,
  held: 'test',
  rate: 2,
  mode: 'charge',
  chargeTime: 0.5,
  levels: LEVELS,
  fire(ctx, ev) {
    trace.events.push(`bow.fire:${ctx.player.weapon.charge.toFixed(2)}`);
    ctx.shoot({ proj: 't.shot', angle: ev.angle, speed: 700, damage: 20 * ctx.player.weapon.charge, element: 'wind' });
  },
});
defineSkill({
  id: 't.pulse',
  name: T('시험 맥'),
  desc: T('둘레를 친다.'),
  element: 'moon',
  icon: ICON,
  cooldown: 2,
  levels: LEVELS,
  awaken: { requires: 't.luck', name: T('깨어난 맥'), desc: T('더 넓다.') },
  cast(ctx) {
    trace.events.push('pulse.cast');
    ctx.hitCircle(ctx.player.x, ctx.player.y, 120, { damage: 5 * ctx.level, element: 'moon' });
  },
  onEnter() {
    trace.events.push('pulse.enter');
  },
});
defineSkill({
  id: 't.aura',
  name: T('시험 기운'),
  desc: T('늘 켜져 있다.'),
  element: 'frost',
  icon: ICON,
  cooldown: 0,
  levels: LEVELS,
  update(ctx) {
    if (ctx.every('tick', 0.5)) trace.events.push('aura.tick');
  },
});
defineCard({ id: 't.fire1', name: T('불 하나'), desc: T('피해가 는다.'), suit: 'fire', rank: 'pi', icon: ICON, mods: (n) => [{ stat: 'damage', pct: 0.1 * n }] });
defineCard({ id: 't.fire2', name: T('불 둘'), desc: T('체력이 는다.'), suit: 'fire', rank: 'tti', icon: ICON, mods: (n) => [{ stat: 'maxHp', add: 20 * n }] });
defineCard({ id: 't.luck', name: T('복'), desc: T('운이 는다.'), suit: 'luck', rank: 'gwang', icon: ICON, mods: () => [{ stat: 'luck', add: 1 }] });
defineCard({
  id: 't.echo',
  name: T('메아리'),
  desc: T('맞히면 한 번 더 친다.'),
  suit: 'shock',
  rank: 'kkut',
  icon: ICON,
  hooks: {
    onAcquire() {
      trace.events.push('echo.acquire');
    },
    onNodeEnter() {
      trace.events.push('echo.enter');
    },
    onHit(ctx, ev) {
      trace.events.push('echo.onHit');
      // 훅 안에서 낸 피해는 다시 onHit 을 부르지 않아야 한다
      ctx.hit(ev.target, { damage: 1, raw: true });
    },
    onCrit() {
      trace.events.push('echo.onCrit');
    },
    onKill() {
      trace.events.push('echo.onKill');
    },
    onUsurp() {
      trace.events.push('echo.onUsurp');
    },
    onCrowCut() {
      trace.events.push('echo.onCrowCut');
    },
    onDash() {
      trace.events.push('echo.onDash');
    },
    onDashEnd() {
      trace.events.push('echo.onDashEnd');
    },
    onHurt() {
      trace.events.push('echo.onHurt');
    },
    onHeal() {
      trace.events.push('echo.onHeal');
    },
    onFire() {
      trace.events.push('echo.onFire');
    },
    onSkill() {
      trace.events.push('echo.onSkill');
    },
    onActive() {
      trace.events.push('echo.onActive');
    },
    onLevelUp() {
      trace.events.push('echo.onLevelUp');
    },
    onPickup(_ctx, kind) {
      trace.events.push(`echo.onPickup:${kind}`);
    },
    onNodeClear() {
      trace.events.push('echo.onNodeClear');
    },
  },
});
defineCard({
  id: 't.tweak',
  name: T('손질'),
  desc: T('셈을 고친다.'),
  suit: 'moon',
  rank: 'pi',
  icon: ICON,
  hooks: {
    modifyHit(_ctx, spec) {
      if (spec.source?.kind === 'weapon') spec.damage += 5;
    },
    modifyShot(_ctx, spec) {
      if (spec.source?.kind === 'weapon') spec.pierce = (spec.pierce ?? 0) + 1;
    },
    modifyHurt(_ctx, damage) {
      return damage * 0.5;
    },
  },
});
defineSet({
  id: 't.blaze',
  name: T('불 족보'),
  desc: T('불 세 장.'),
  need: { suit: 'fire', count: 3 },
  mods: [{ stat: 'critChance', add: 0.2 }],
  hooks: {
    onAcquire() {
      trace.events.push('blaze.acquire');
    },
  },
});
defineSet({ id: 't.pair', name: T('짝 족보'), desc: T('두 장.'), need: { cards: ['t.luck', 't.echo'] }, mods: [{ stat: 'armor', add: 3 }] });
defineAlly({
  id: 't.scarecrow',
  name: T('시험 허수아비'),
  rig: 'test',
  radius: 14,
  life: 5,
  taunt: true,
  hp: 30,
  brain(ally) {
    ally.data.ticks = (ally.data.ticks ?? 0) + 1;
  },
});
defineCharacter({
  id: 't.char',
  name: T('시험 손님'),
  epithet: T('시험용'),
  blurb: [T('시험한다.')],
  rig: 'test',
  base: { maxHp: 100, moveSpeed: 200, critChance: 0 },
  weapon: 't.gun',
  passive: { name: T('없음'), desc: T('없다.') },
  active: {
    name: T('막'),
    desc: T('보호막을 두른다.'),
    cooldown: 5,
    icon: ICON,
    cast(ctx) {
      trace.events.push('char.active');
      ctx.addShield(20);
    },
  },
  dash: { dist: 120, time: 0.2, iframes: 0.3, cooldown: 1, charges: 2 },
});

// ── 닭 ──────────────────────────────────────────────────────────────────────
const base = { blurb: T('시험용 닭이다.'), look: LOOK, radius: 12, xp: 1 };
defineEnemy({ ...base, id: 't.dummy', name: T('허수'), tier: 'grunt', hp: 100, speed: 0, touch: 0, move: { kind: 'static' } });
defineEnemy({ ...base, id: 't.tank', name: T('덩치'), tier: 'heavy', hp: 100000, speed: 0, touch: 0, mass: 5, move: { kind: 'static' } });
defineEnemy({ ...base, id: 't.walker', name: T('걷는 닭'), tier: 'grunt', hp: 40, speed: 60, touch: 10, move: { kind: 'chase' } });
defineEnemy({
  ...base,
  id: 't.tough',
  name: T('질긴 닭'),
  tier: 'grunt',
  hp: 100,
  speed: 0,
  touch: 0,
  move: { kind: 'static' },
  resist: { fire: 0.5, frost: 1.5 },
  immune: ['stun'],
});
defineEnemy({ ...base, id: 't.leader', name: T('앞닭'), tier: 'grunt', hp: 60, speed: 40, touch: 5, move: { kind: 'chase' } });
defineEnemy({ ...base, id: 't.minion', name: T('뒷닭'), tier: 'fodder', hp: 20, speed: 40, touch: 5, radius: 9, move: { kind: 'chase' } });
defineEnemy({ ...base, id: 't.chick', name: T('잔닭'), tier: 'fodder', hp: 5, speed: 50, touch: 3, radius: 7, move: { kind: 'swarm' }, noLeader: true });
defineEnemy({
  ...base,
  id: 't.elite',
  name: T('큰닭'),
  tier: 'elite',
  hp: 300,
  speed: 30,
  touch: 8,
  radius: 20,
  move: { kind: 'chase' },
  onSpawn() {
    trace.events.push('elite.onSpawn');
  },
  onDeath() {
    trace.events.push('elite.onDeath');
  },
  onHurt() {
    trace.events.push('elite.onHurt');
  },
  onTick() {
    trace.events.push('elite.onTick');
  },
});
defineEnemy({
  ...base,
  id: 't.shooter',
  name: T('쏘는 닭'),
  tier: 'grunt',
  hp: 40,
  speed: 0,
  touch: 0,
  move: { kind: 'static' },
  attacks: [{ kind: 'shoot', cooldown: 2, windup: 0.5, pattern: { shape: 'aimed', proj: 't.eb', count: 3, spread: 0.4, speed: 200, damage: 10 } }],
});
defineEnemy({
  ...base,
  id: 't.charger',
  name: T('받는 닭'),
  tier: 'grunt',
  hp: 60,
  speed: 0,
  touch: 0,
  move: { kind: 'static' },
  attacks: [{ kind: 'charge', cooldown: 3, windup: 0.5, speed: 500, dist: 400, damage: 15, range: [0, 380] }],
});
defineEnemy({
  ...base,
  id: 't.leaper',
  name: T('뛰는 닭'),
  tier: 'grunt',
  hp: 60,
  speed: 0,
  touch: 0,
  move: { kind: 'static' },
  attacks: [{ kind: 'leap', cooldown: 3, windup: 0.4, airtime: 0.5, radius: 50, damage: 12, maxDist: 400 }],
});
defineEnemy({
  ...base,
  id: 't.slammer',
  name: T('찍는 닭'),
  tier: 'grunt',
  hp: 60,
  speed: 0,
  touch: 0,
  move: { kind: 'static' },
  attacks: [{ kind: 'slam', cooldown: 2, windup: 0.5, radius: 80, damage: 14, status: [{ id: 'slow', power: 0.4, duration: 2 }], range: [0, 90] }],
});
defineEnemy({
  ...base,
  id: 't.summoner',
  name: T('부르는 닭'),
  tier: 'grunt',
  hp: 60,
  speed: 0,
  touch: 0,
  move: { kind: 'static' },
  attacks: [{ kind: 'summon', cooldown: 2, windup: 0.4, enemy: 't.chick', count: 2, max: 4 }],
});
defineEnemy({
  ...base,
  id: 't.crier',
  name: T('우는 닭'),
  tier: 'grunt',
  hp: 80,
  speed: 0,
  touch: 0,
  move: { kind: 'static' },
  attacks: [{ kind: 'crow', cooldown: 6, windup: 0.4, charge: 2, radius: 200, damage: 20, buff: 0.5 }],
});
defineEnemy({
  ...base,
  id: 't.layer',
  name: T('낳는 닭'),
  tier: 'grunt',
  hp: 60,
  speed: 0,
  touch: 0,
  move: { kind: 'static' },
  attacks: [{ kind: 'lay', cooldown: 2, windup: 0.4, enemy: 't.chick', hatch: 1, max: 2 }],
});
defineEnemy({
  ...base,
  id: 't.burster',
  name: T('터지는 닭'),
  tier: 'fodder',
  hp: 30,
  speed: 80,
  touch: 0,
  move: { kind: 'chase' },
  attacks: [{ kind: 'burst', cooldown: 1, windup: 0.4, fuse: 0.6, radius: 70, damage: 18, range: [0, 60] }],
});
defineEnemy({
  ...base,
  id: 't.zoner',
  name: T('까는 닭'),
  tier: 'grunt',
  hp: 60,
  speed: 0,
  touch: 0,
  move: { kind: 'static' },
  attacks: [
    {
      kind: 'zone',
      cooldown: 2,
      windup: 0.4,
      at: 'target',
      // 전조 0.1 은 엔진이 0.45 로 올려야 한다
      zone: { shape: { kind: 'circle', r: 50 }, visual: 'fire', delay: 0.1, duration: 0, damage: 9 },
    },
  ],
});
defineEnemy({
  ...base,
  id: 't.scripter',
  name: T('꾀닭'),
  tier: 'grunt',
  hp: 60,
  speed: 50,
  touch: 0,
  move: { kind: 'static' },
  attacks: [
    {
      kind: 'script',
      cooldown: 2,
      windup: 0.4,
      *run(e, ctx) {
        trace.events.push('script.start');
        ctx.setAnim(e, 'attack');
        ctx.shoot(e, { proj: 't.eb', angle: ctx.aim(e), speed: 150, damage: 5 });
        yield 0.3;
        ctx.pattern(e, { shape: 'ring', proj: 't.eb', count: 6, speed: 120, damage: 5 });
        yield 0.2;
        trace.events.push('script.end');
      },
    },
  ],
});
defineEnemy({
  ...base,
  id: 't.hasty',
  name: T('성급한 닭'),
  tier: 'grunt',
  hp: 60,
  speed: 0,
  touch: 0,
  move: { kind: 'static' },
  // 전조 0.1 은 엔진이 0.35 로 올려야 한다
  attacks: [{ kind: 'slam', cooldown: 2, windup: 0.1, radius: 80, damage: 5, range: [0, 200] }],
});
for (const kind of ['chase', 'swarm', 'wander', 'flee', 'static'] as const) {
  defineEnemy({ ...base, id: `t.move.${kind}`, name: T('걸음'), tier: 'grunt', hp: 50, speed: 80, touch: 0, move: { kind } });
}
defineEnemy({ ...base, id: 't.move.keepRange', name: T('걸음'), tier: 'grunt', hp: 50, speed: 80, touch: 0, move: { kind: 'keepRange', min: 200, max: 300, strafe: true } });
defineEnemy({ ...base, id: 't.move.orbit', name: T('걸음'), tier: 'grunt', hp: 50, speed: 80, touch: 0, move: { kind: 'orbit', radius: 150 } });
defineEnemy({ ...base, id: 't.move.hop', name: T('걸음'), tier: 'grunt', hp: 50, speed: 80, touch: 0, move: { kind: 'hop', interval: 0.6, dist: 60 } });
defineEnemy({ ...base, id: 't.move.zigzag', name: T('걸음'), tier: 'grunt', hp: 50, speed: 80, touch: 0, move: { kind: 'zigzag', period: 1, width: 60 } });
defineEnemy({ ...base, id: 't.move.ambush', name: T('걸음'), tier: 'grunt', hp: 50, speed: 80, touch: 0, move: { kind: 'ambush', wake: 150 } });

defineAffix({
  id: 't.big',
  name: T('큰'),
  desc: T('체력이 두 배다.'),
  hpMul: 2,
  speedMul: 1.2,
  damageMul: 1.5,
  scaleMul: 1.25,
  onSpawn() {
    trace.events.push('affix.onSpawn');
  },
  onDeath() {
    trace.events.push('affix.onDeath');
  },
});
defineAffix({ id: 't.late', name: T('늦은'), desc: T('깊은 곳에서만 나온다.'), minDepth: 99 });

// ── 우두머리 ────────────────────────────────────────────────────────────────
function* bossIntro(ctx: BossCtx): Script {
  trace.events.push('boss.enter0');
  ctx.bark({ ko: '왔느냐.' }, 1);
  yield 0.2;
}
function* bossEnrage(ctx: BossCtx): Script {
  trace.events.push(`boss.enter1:invuln=${ctx.boss.boss?.invuln}`);
  ctx.summonFlock([
    { enemy: 't.leader', count: 1 },
    { enemy: 't.minion', count: 2 },
  ]);
  yield 0.3;
}
defineBoss({
  id: 't.boss',
  name: T('시험 우두머리'),
  title: T('시험의 문지기'),
  act: 1,
  look: { ...LOOK, size: 120 },
  hp: 1000,
  speed: 60,
  radius: 40,
  touch: 10,
  bar: { paper: '#eee', ink: '#a00', seal: '試', edge: 'ink' },
  phases: [
    {
      until: 0.5,
      enter: bossIntro,
      patterns: [
        {
          id: 'spray',
          *run(ctx) {
            trace.events.push('boss.spray');
            yield* ctx.patternAndWait({ shape: 'ring', proj: 't.eb', count: 8, speed: 150, damage: 6, repeat: 2, interval: 0.2 });
          },
        },
      ],
      rest: [0.2, 0.3],
      move: { kind: 'static' },
    },
    {
      until: 0,
      enter: bossEnrage,
      patterns: [
        {
          id: 'spray2',
          *run(ctx) {
            trace.events.push(`boss.spray2:phase=${ctx.phase}`);
            yield* ctx.patternAndWait({ shape: 'aimed', proj: 't.eb', count: 3, spread: 0.3, speed: 150, damage: 6 });
          },
        },
      ],
      rest: [0.2, 0.3],
      move: { kind: 'static' },
    },
  ],
  intro: [T('시험이 시작된다.')],
  blurb: T('시험용 우두머리다.'),
});

/** BossCtx 의 도우미를 하나씩 불러 보는 우두머리. data 로 어떤 무늬를 돌릴지 고른다 */
export const bossScript: { run: ((ctx: BossCtx) => Script) | null } = { run: null };
defineBoss({
  id: 't.puppet',
  name: T('꼭두각시'),
  title: T('시험의 인형'),
  act: 0,
  look: { ...LOOK, size: 120 },
  hp: 5000,
  speed: 100,
  radius: 40,
  touch: 0,
  bar: { paper: '#eee', ink: '#a00', seal: '試', edge: 'ink' },
  phases: [
    {
      until: 0,
      patterns: [
        {
          id: 'puppet',
          *run(ctx) {
            if (bossScript.run !== null) {
              const run = bossScript.run;
              bossScript.run = null;
              yield* run(ctx);
              trace.events.push('puppet.done');
            } else {
              yield 0.05;
            }
          },
        },
      ],
      rest: [0, 0],
      move: { kind: 'static' },
    },
  ],
  intro: [T('인형이 선다.')],
  blurb: T('시키는 대로 한다.'),
});

/** 무늬 고르기(거리 · 무게 · 재사용 대기)와 손수 짠 쓰러지는 연출을 보는 우두머리. 무늬는 이름만 적고 끝난다 */
const picked = (name: string) =>
  function* (): Script {
    trace.events.push(`pick.${name}`);
    yield 0.05;
  };
defineBoss({
  id: 't.chooser',
  name: T('고르는 닭'),
  title: T('시험의 저울'),
  act: 0,
  look: { ...LOOK, size: 120 },
  hp: 5000,
  speed: 100,
  radius: 40,
  touch: 0,
  bar: { paper: '#eee', ink: '#a00', seal: '試', edge: 'ink' },
  phases: [
    {
      until: 0,
      patterns: [
        { id: 'near', range: [0, 100], run: picked('near') },
        { id: 'heavy', range: [100, 250], weight: 8, run: picked('heavy') },
        { id: 'lightA', range: [100, 250], run: picked('lightA') },
        { id: 'lightB', range: [100, 250], run: picked('lightB') },
        { id: 'never', range: [100, 250], weight: 0, run: picked('never') },
        { id: 'slow', range: [400, 9999], cooldown: 2, run: picked('slow') },
        { id: 'filler', range: [400, 9999], run: picked('filler') },
      ],
      rest: [0.1, 0.1],
      move: { kind: 'static' },
    },
  ],
  *death(ctx) {
    trace.events.push('chooser.death');
    ctx.bark(T('저울이 기운다.'), 1);
    yield 0.5;
    trace.events.push('chooser.gone');
  },
  intro: [T('저울이 선다.')],
  blurb: T('고르고 또 고른다.'),
});

// ── 소품 · 경 ───────────────────────────────────────────────────────────────
defineProp({ id: 't.crate', name: T('궤짝'), rig: 'test', r: 16, solid: true, hp: 20, drop: [{ kind: 'coin', chance: 1, value: 3 }] });
defineProp({ id: 't.wall', name: T('담'), rig: 'test', rect: { w: 80, h: 20 }, solid: true });
defineProp({ id: 't.hay', name: T('짚'), rig: 'test', r: 20, solid: false, hp: 10, drop: [{ kind: 'xp', chance: 1, value: 2 }] });
defineBiome({
  id: 't.yard',
  act: 1,
  name: T('시험 마당'),
  place: T('시험장'),
  ground: 'test',
  ambient: { night: '#000', fog: '#111', light: '#fff' },
  props: [],
  spawns: [
    { enemy: 't.leader', cost: 3, weight: 1 },
    { enemy: 't.minion', cost: 1, weight: 1, role: 'minion' },
  ],
  elites: ['t.elite'],
  bosses: ['t.boss'],
  arena: { w: [1400, 1400], h: [1000, 1000] },
  jangdan: 0,
});
defineBiome({
  id: 't.cluttered',
  act: 1,
  name: T('어질러진 마당'),
  place: T('시험장'),
  ground: 'test',
  ambient: { night: '#000', fog: '#111', light: '#fff' },
  props: [
    { prop: 't.crate', density: 6 },
    { prop: 't.wall', density: 4 },
    { prop: 't.hay', density: 4 },
  ],
  spawns: [
    { enemy: 't.leader', cost: 3, weight: 1 },
    { enemy: 't.minion', cost: 1, weight: 1, role: 'minion' },
  ],
  elites: ['t.elite'],
  bosses: ['t.boss'],
  arena: { w: [1400, 1600], h: [1000, 1200] },
  jangdan: 0,
});
defineBiome({
  id: 't.criers',
  act: 1,
  name: T('우는 마당'),
  place: T('시험장'),
  ground: 'test',
  ambient: { night: '#000', fog: '#111', light: '#fff' },
  props: [],
  spawns: [
    { enemy: 't.crier', cost: 3, weight: 1 },
    { enemy: 't.minion', cost: 1, weight: 1, role: 'minion' },
  ],
  elites: ['t.elite'],
  bosses: ['t.puppet'],
  arena: { w: [1400, 1400], h: [1000, 1000] },
  jangdan: 0,
});

/** 시험 콘텐츠만으로 세운 작은 싸움. 밤손님은 (0, 0) 에 서고, 닭은 저절로 나오지 않는다 */
export function simWorld(opts: TestWorldOpts = {}): ReturnType<typeof makeTestWorld> {
  trace.reset();
  return makeTestWorld({ charId: 't.char', ...opts, spec: { biomeId: 't.yard', nodeIndex: 0, ...opts.spec } });
}
