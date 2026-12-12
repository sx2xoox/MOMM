/**
 * 저울만 쓰는 정의. 게임 콘텐츠가 아니다 — 저울이 돌 때만 등록소에 들어간다(id 가 'balance.' 로 시작한다).
 *
 *  - 과녁 닭(DUMMY): 걷지도 치지도 않는다. 막기·저항·면역이 없다. 체력은 REF_HP 이고, 맞을 때마다 장부에 적은 뒤
 *    체력을 다시 채운다 — 쓰러지지 않으니 쓰러뜨림에서 피는 덤(각성 불기둥, 덤 발)과 끝내기(체력 n% 아래)는 세지 않는다.
 *  - 빈 밤손님(NEUTRAL_GUEST): 버릇·시작 재주·시작 패가 없고 스탯이 기본값인 밤손님. 연장·재주·패 하나만 잴 때 든다.
 *  - 밤손님 사본(guestVariant): 진짜 밤손님을 그대로 베끼되 버릇을 빼거나(무엇을 더하는지 견주려고),
 *    맞은 것을 장부에 적는 훅(onHurt)을 덧붙인다.
 */
import { Characters, Enemies, defineCharacter, defineEnemy } from '@/sim/registry';
import type { CharacterDef, Enemy, EnemyDef, HurtEvent, PlayerCtx, PlayerHooks } from '@/sim/types';
import { recordHit, recordHurt } from './ledger';

export const DUMMY = 'balance.dummy';
export const NEUTRAL_GUEST = 'balance.guest';
/** 과녁의 체력. 체력에 비례하는 덤(몬안돌 · 씨름 따위)은 이 체력의 닭을 친 것으로 잰다. 이경 장닭 남짓이다 */
export const REF_HP = 100;
export const DUMMY_RADIUS = 14;

let ready = false;

/** 저울의 정의를 등록한다. 콘텐츠를 읽은 뒤 한 번 부른다(두 번 불러도 된다) */
export function registerProbes(): void {
  if (ready) return;
  ready = true;
  // 생김새는 그리지 않으니 아무 닭의 것을 빌린다(등록소 순서로 첫 장닭)
  const plain = Enemies.all().find((e) => e.tier === 'grunt') ?? Enemies.all()[0];
  if (plain === undefined) throw new Error('[balance] 닭 정의가 하나도 없다');
  const dummy: EnemyDef = {
    id: DUMMY,
    name: { ko: '과녁' },
    blurb: { ko: '저울의 과녁.' },
    tier: 'grunt',
    look: plain.look,
    hp: REF_HP,
    speed: 0,
    radius: DUMMY_RADIUS,
    mass: 1,
    touch: 0,
    xp: 0,
    move: { kind: 'static' },
    noLeader: true,
    onHurt(e: Enemy, ctx, damage: number) {
      recordHit(ctx.world, e, damage);
      // 쓰러지지 않게 곧바로 채운다(엔진은 onHurt 뒤에 체력을 본다)
      e.hp = e.maxHp;
    },
  };
  defineEnemy(dummy);

  const base = Characters.get('jokjebi');
  defineCharacter({
    ...base,
    id: NEUTRAL_GUEST,
    base: undefined,
    altWeapons: undefined,
    startSkill: undefined,
    startCards: undefined,
    unlock: undefined,
    passive: { name: { ko: '없음' }, desc: { ko: '없음' } },
    active: { ...base.active, cast() {} },
  });
}

/** 버릇을 덜어 낸 사본, 또는 맞은 것을 장부에 적는 사본. 같은 사본은 한 번만 등록한다 */
export function guestVariant(charId: string, opts: { passive?: boolean; logHurt?: boolean; active?: boolean }): string {
  const passive = opts.passive !== false;
  const active = opts.active !== false;
  const log = opts.logHurt === true;
  const id = `balance.${charId}.${passive ? 'p' : 'np'}${active ? 'a' : 'na'}${log ? '.log' : ''}`;
  if (Characters.has(id)) return id;
  const def = Characters.get(charId);
  const hooks: PlayerHooks = passive && def.passive.hooks ? { ...def.passive.hooks } : {};
  if (log) {
    const inner = hooks.onHurt;
    hooks.onHurt = (ctx: PlayerCtx, ev: HurtEvent) => {
      if (inner) inner(ctx, ev);
      recordHurt(ctx.world, ev);
    };
  }
  const copy: CharacterDef = {
    ...def,
    id,
    unlock: undefined,
    passive: { ...def.passive, mods: passive ? def.passive.mods : undefined, hooks },
    active: active ? def.active : { ...def.active, cast() {} },
  };
  defineCharacter(copy);
  return id;
}
