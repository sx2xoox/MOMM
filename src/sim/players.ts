/**
 * 밤손님: 만들기, 걸음(가속·멈춤·미끄러짐), 회피, 연장 쏘기, 재주, 고유 재주, 회복, 부축.
 * 이 기기의 밤손님(local)만 여기서 움직인다. 남의 밤손님은 그쪽 기기가 보내 준 값을 net 이 적어 넣는다.
 */
import { Rng } from '@/core/rng';
import { EMPTY_INPUT } from '@/input/types';
import type { InputFrame } from '@/input/types';
import { Characters } from './registry';
import { DT } from './types';
import type { FireEvent, StatMod } from './types';
import { MUZZLE_DIST, PLAYER_HURT_RADIUS, PLAYER_RADIUS } from './internal';
import type { SimPlayer } from './internal';
import { Stats } from './stats';
import { clampToArena, pushOutOfProps } from './arena';
import { clearBuffs, dispatch, initBuild, tickBuffs } from './build';
import type { PlayerBuild } from './build';
import { REVIVE_SHARE, tickPlayerStatuses } from './damage';
import { hasFlag } from './mods';
import type { World } from './world';

/** 다 붙는 데 0.08초, 서는 데 0.06초 */
const ACCEL_TIME = 0.08;
const STOP_TIME = 0.06;
/** 모으기 연장: 살짝 눌렀다 떼도 이만큼은 모인 것으로 친다 */
export const MIN_CHARGE = 0.15;
const REVIVE_RANGE = 60;
const REVIVE_TIME = 3;
/** 쓰러진 채 싸움이 끝난 밤손님이 다음 길목에서 일어설 때의 체력 몫 (부축·되살아나기와는 다른 규칙) */
const STAND_UP_HP = 0.3;
const MAX_SLOW = 0.8;
/** 무거운 전대(heavyPurse): 가진 엽전 PURSE_STEP 마다 걸음 −1%, PURSE_MAX_STEPS 번까지(−30%) */
export const PURSE_STEP = 20;
export const PURSE_MAX_STEPS = 30;
/** 한 우물(skillEcho): 재주의 cast 가 나간 뒤 같은 cast 가 한 번 더 나가기까지. cast 없는 재주를 쥐면 대신 재주 피해 +60% */
export const ECHO_DELAY = 0.3;
export const ECHO_POWER = 0.6;

export interface PlayerInit {
  slot: number;
  name: string;
  charId: string;
  /** 생략하면 캐릭터의 기본 연장 */
  weaponId?: string;
  /** 이 기기가 움직이는 밤손님인가 */
  local: boolean;
  /** 굴의 영구 강화·밤눈에서 온 보정치 */
  metaMods: StatMod[];
  /** 굴의 특전 이름표 (엔진은 간직만 한다) */
  perks: string[];
}

const fireEvent: FireEvent = { angle: 0, shot: 0, x: 0, y: 0 };

export function createPlayer(w: World, init: PlayerInit): SimPlayer {
  const ch = Characters.get(init.charId);
  const p: SimPlayer = {
    id: init.slot,
    x: 0,
    y: 0,
    px: 0,
    py: 0,
    vx: 0,
    vy: 0,
    radius: PLAYER_RADIUS,
    slot: init.slot,
    local: init.local,
    name: init.name,
    charId: ch.id,
    hurtRadius: PLAYER_HURT_RADIUS,
    aim: 0,
    aimDist: EMPTY_INPUT.aimDist,
    facing: 1,
    hp: 0,
    maxHp: 0,
    shield: 0,
    alive: true,
    downed: false,
    revive: 0,
    iframes: 0,
    dashT: 0,
    dashCharges: ch.dash.charges,
    dashMax: ch.dash.charges,
    dashRecharge: 0,
    hurtT: 0,
    recoil: 0,
    moveAmt: 0,
    level: 1,
    stats: new Stats(),
    weapon: { defId: ch.weapon, level: 1, awakened: false, cd: 0, charge: 0, shots: 0 },
    skills: [],
    cards: [],
    sets: [],
    activeCd: 0,
    activeMaxCd: ch.active.cooldown,
    statuses: [],
    coins: 0,
    kills: 0,
    damageDealt: 0,
    damageTaken: 0,
    gauges: {},
    input: { ...EMPTY_INPUT },
    rng: new Rng(w.seed).fork(`player:${init.slot}`),
    charDef: ch,
    build: null as unknown as PlayerBuild,
    counters: {},
    metaMods: init.metaMods.slice(),
    perks: init.perks.slice(),
    wasFiring: false,
    dashDx: 1,
    dashDy: 0,
    dashSpeed: 0,
    dotAcc: 0,
    healShown: 0,
    statRev: -1,
    revivesUsed: 0,
    lastAttacker: null,
    zoneSlow: 0,
    zoneSlowT: 0,
    pickupR: 70,
    buffs: [],
    purseSteps: 0,
    echoes: [],
    echoPower: false,
  };
  initBuild(w, p, init.weaponId);
  syncStats(p);
  p.hp = p.maxHp;
  p.dashCharges = p.dashMax;
  return p;
}

/**
 * 스탯에서 따라 나오는 값(최대 체력, 회피 횟수, 줍는 범위)을 맞춘다.
 * 최대 체력이 늘면 늘어난 만큼 체력도 찬다.
 */
export function syncStats(p: SimPlayer): void {
  const st = p.stats;
  if (st.rev === p.statRev) return;
  p.statRev = st.rev;
  const max = Math.max(1, Math.round(st.get('maxHp')));
  if (max !== p.maxHp) {
    const gain = max - p.maxHp;
    p.maxHp = max;
    if (gain > 0 && p.alive && !p.downed) p.hp += gain;
    if (p.hp > max) p.hp = max;
  }
  // 0 이하면 몸날리기를 못 한다 (묶인 발목). 화면은 dashMax === 0 이면 몸날리기 칸을 감춘다
  p.dashMax = Math.max(0, p.charDef.dash.charges + Math.round(st.get('dashCharges')));
  if (p.dashCharges > p.dashMax) p.dashCharges = p.dashMax;
  p.pickupR = st.get('pickupRadius');
}

/**
 * 무거운 전대(heavyPurse): 가진 엽전에 맞춰 판의 보정 'purse'(걸음 −1% × floor(엽전 / 20), −30% 까지)를 다시 단다.
 * 엽전이 어디서 바뀌든(줍기 · ctx.addCoins · 장터 · 함께하기) 이 기기의 밤손님은 틱마다 맞춘다. 깃발이 꺼져 있으면 걷는다.
 */
export function syncPurse(w: World, p: SimPlayer): void {
  const steps = hasFlag(w.mods, 'heavyPurse') ? Math.min(PURSE_MAX_STEPS, Math.floor(Math.max(0, p.coins) / PURSE_STEP)) : 0;
  // 판 진행 층이 보정을 다시 세우며 'purse' 를 걷었을 수도 있다: 걸린 것이 있는지도 본다
  if (steps === p.purseSteps && (steps > 0) === (p.stats.modsOf('purse').length > 0)) return;
  p.purseSteps = steps;
  if (steps > 0) p.stats.setMods('purse', [{ stat: 'moveSpeed', pct: -0.01 * steps }]);
  else p.stats.clearMods('purse');
}

/** 한 우물(skillEcho): cast 없는 재주(재사용 0, update 만 도는 것)를 쥔 동안 판의 보정 'echo' 로 재주 피해 +60% */
export function syncEchoPower(w: World, p: SimPlayer): void {
  let on = false;
  if (hasFlag(w.mods, 'skillEcho')) {
    const defs = p.build.skillDefs;
    for (let i = 0; i < defs.length; i++) {
      if (defs[i].cast === undefined || defs[i].cooldown <= 0) {
        on = true;
        break;
      }
    }
  }
  if (on === p.echoPower && on === (p.stats.modsOf('echo').length > 0)) return;
  p.echoPower = on;
  if (on) p.stats.setMods('echo', [{ stat: 'skillPower', pct: ECHO_POWER }]);
  else p.stats.clearMods('echo');
}

/** 싸움을 시작할 때: 자리를 잡고, 싸움 한 번짜리 상태를 비운다 */
export function resetForCombat(w: World, p: SimPlayer, x: number, y: number, seed: number): void {
  // 시간이 0 부터 다시 흐른다: 지난 싸움에서 걸린 잠깐짜리 보정은 여기서 끝난다
  clearBuffs(p);
  p.echoes.length = 0;
  syncPurse(w, p);
  syncEchoPower(w, p);
  syncStats(p);
  p.x = p.px = x;
  p.y = p.py = y;
  p.vx = 0;
  p.vy = 0;
  p.alive = true;
  if (p.downed || p.hp <= 0) p.hp = Math.max(1, Math.round(p.maxHp * STAND_UP_HP));
  p.downed = false;
  p.revive = 0;
  p.iframes = 1;
  p.dashT = 0;
  p.dashCharges = p.dashMax;
  p.dashRecharge = 0;
  p.hurtT = 0;
  p.recoil = 0;
  p.moveAmt = 0;
  p.shield = 0;
  p.statuses.length = 0;
  p.dotAcc = 0;
  p.healShown = 0;
  p.zoneSlow = 0;
  p.zoneSlowT = 0;
  p.wasFiring = false;
  p.lastAttacker = null;
  p.weapon.cd = 0.25;
  p.weapon.charge = 0;
  p.weapon.shots = 0;
  p.activeCd = 0;
  const haste = 1 + p.stats.get('skillHaste');
  const defs = p.build.skillDefs;
  for (let i = 0; i < p.skills.length; i++) {
    const s = p.skills[i];
    s.maxCd = defs[i].cooldown / haste;
    // 재주가 한꺼번에 터지지 않게 엇갈려 시작한다
    s.cd = Math.min(s.maxCd, 0.7 + 0.35 * i);
  }
  // 같은 주문서(씨앗)와 같은 구성이면 같은 싸움이 나오게 한다
  p.rng = new Rng(seed).fork(`player:${p.slot}`);
  p.input.mx = 0;
  p.input.my = 0;
  p.input.fire = false;
  p.input.dash = false;
  p.input.skill = false;
  p.input.interact = false;
}

function fire(w: World, p: SimPlayer): void {
  const b = p.build;
  const wp = p.weapon;
  const def = b.weaponDef;
  wp.shots++;
  const ev = fireEvent;
  ev.angle = p.aim;
  ev.shot = wp.shots;
  ev.x = p.x + Math.cos(p.aim) * MUZZLE_DIST;
  ev.y = p.y + Math.sin(p.aim) * MUZZLE_DIST;
  // 연장이 이 발을 물렀다(구슬이 아직 나가 있다 따위): 소리도, 발 수도, onFire 도 없다
  if (def.fire(b.weaponCtx, ev) === false) {
    wp.shots--;
    return;
  }
  p.recoil = 1;
  w.emit('sfx', ev.x, ev.y, undefined, undefined, undefined, p.slot, undefined, def.sound ?? def.id);
  if (b.lists.onFire.length > 0) {
    // 훅이 또 쏘면 ev 가 덮이므로 값을 되돌려 놓고 넘긴다
    ev.angle = p.aim;
    ev.shot = wp.shots;
    ev.x = p.x + Math.cos(p.aim) * MUZZLE_DIST;
    ev.y = p.y + Math.sin(p.aim) * MUZZLE_DIST;
    dispatch(w, p, 'onFire', ev);
  }
}

function updateWeapon(w: World, p: SimPlayer, holding: boolean): void {
  const b = p.build;
  const wp = p.weapon;
  const def = b.weaponDef;
  if (def.update !== undefined) def.update(b.weaponCtx);
  const rate = def.rateAt !== undefined ? def.rateAt(wp.level, wp.awakened) : def.rate;
  const interval = 1 / Math.max(0.05, rate * p.stats.get('fireRate'));
  if (def.mode === 'charge') {
    if (wp.cd > 0) wp.cd -= DT;
    if (holding && wp.cd <= 0) {
      const ct = def.chargeTimeAt !== undefined ? def.chargeTimeAt(wp.level, wp.awakened) : (def.chargeTime ?? 1);
      wp.charge = Math.min(1, wp.charge + DT / Math.max(0.05, ct));
    } else if (!holding && p.wasFiring && wp.charge > 0) {
      if (wp.charge < MIN_CHARGE) wp.charge = MIN_CHARGE;
      fire(w, p);
      wp.charge = 0;
      wp.cd = interval;
    } else if (!holding) {
      wp.charge = 0;
    }
  } else {
    wp.cd -= DT;
    if (holding) {
      // 남은 조각 시간을 다음 발에 넘겨야 연사 속도가 틱에 깎이지 않는다
      if (wp.cd <= 0) {
        fire(w, p);
        wp.cd += interval;
        if (wp.cd < 0) wp.cd = 0;
      }
    } else if (wp.cd < 0) {
      wp.cd = 0;
    }
  }
  p.wasFiring = holding;
}

/**
 * 한 우물: 기다리던 메아리를 내보낸다. 같은 칸에 같은 재주가 아직 있어야 한다. 재사용은 건드리지 않고 onSkill 도 부르지 않는다.
 * 메아리 cast 안에서는 ctx.echo 가 켜져 refund · refundSelf · addCoins · count 가 두 번 일어나지 않는다
 */
function updateEchoes(w: World, p: SimPlayer): void {
  const list = p.echoes;
  const b = p.build;
  let k = 0;
  for (let i = 0; i < list.length; i++) {
    const ec = list[i];
    ec.t -= DT;
    if (ec.t > 0) {
      list[k++] = ec;
      continue;
    }
    const def = b.skillDefs[ec.at];
    if (def !== undefined && def.id === ec.id && def.cast !== undefined && w.inCombat && !w.combat.cleared) {
      const ctx = b.skillCtx[ec.at];
      ctx.echo = true;
      try {
        def.cast(ctx);
      } finally {
        ctx.echo = false;
      }
    }
  }
  list.length = k;
}

function updateSkills(w: World, p: SimPlayer): void {
  const b = p.build;
  const skills = p.skills;
  if (p.echoes.length > 0) updateEchoes(w, p);
  if (skills.length === 0) return;
  const haste = 1 + p.stats.get('skillHaste');
  const ready = w.targets > 0 && !w.combat.cleared && w.inCombat;
  const echo = hasFlag(w.mods, 'skillEcho');
  for (let i = 0; i < skills.length; i++) {
    const s = skills[i];
    const def = b.skillDefs[i];
    const ctx = b.skillCtx[i];
    if (def.update !== undefined) def.update(ctx);
    if (def.cooldown <= 0) continue;
    s.maxCd = def.cooldown / haste;
    if (s.cd > 0) s.cd -= DT;
    if (s.cd <= 0 && ready) {
      // 재사용을 먼저 건다: cast 안에서 부른 ctx.refund 가 덮어쓰이지 않게
      s.cd = s.maxCd;
      if (def.cast !== undefined) {
        def.cast(ctx);
        if (echo) p.echoes.push({ at: i, id: def.id, t: ECHO_DELAY });
      }
      if (b.lists.onSkill.length > 0) dispatch(w, p, 'onSkill', def.id);
    }
  }
}

function tryRevive(w: World, p: SimPlayer): void {
  let near = false;
  const ps = w.players;
  for (let i = 0; i < ps.length; i++) {
    const o = ps[i];
    if (o === p || !o.alive || o.downed) continue;
    if ((o.x - p.x) * (o.x - p.x) + (o.y - p.y) * (o.y - p.y) <= REVIVE_RANGE * REVIVE_RANGE) {
      near = true;
      break;
    }
  }
  if (near) {
    p.revive += DT / REVIVE_TIME;
    if (p.revive >= 1) {
      p.downed = false;
      p.revive = 0;
      // 부축: 정해진 몫(50%)으로 일으킨다. 회복 배율(healing)을 곱하지 않는다 — 굶는 밤에도 일어선다
      p.hp = Math.max(1, Math.round(p.maxHp * REVIVE_SHARE));
      p.iframes = 2;
      w.emitShared('revive', p.x, p.y, undefined, undefined, undefined, p.slot);
    }
  } else if (p.revive > 0) {
    p.revive = Math.max(0, p.revive - DT / REVIVE_TIME);
  }
}

function updateOne(w: World, p: SimPlayer, input: InputFrame | null | undefined): void {
  p.px = p.x;
  p.py = p.y;
  if (p.hurtT > 0) p.hurtT = Math.max(0, p.hurtT - DT * 3.5);
  if (p.recoil > 0) p.recoil = Math.max(0, p.recoil - DT * 7);
  if (!p.local) return;

  const inp = p.input;
  const src = input ?? EMPTY_INPUT;
  inp.mx = src.mx;
  inp.my = src.my;
  inp.fire = src.fire;
  inp.dash = src.dash;
  inp.skill = src.skill;
  inp.interact = src.interact;
  if (input) {
    inp.aim = src.aim;
    inp.aimDist = src.aimDist;
  }
  tickBuffs(w, p);
  syncPurse(w, p);
  syncEchoPower(w, p);
  syncStats(p);

  if (!p.alive) return;
  if (p.downed) {
    p.vx = 0;
    p.vy = 0;
    p.moveAmt = 0;
    // 쓰러지면 기다리던 메아리도 흩어진다 (일어선 뒤에 뒤늦게 나가지 않게)
    p.echoes.length = 0;
    tryRevive(w, p);
    return;
  }

  if (p.iframes > 0) p.iframes -= DT;
  tickPlayerStatuses(w, p);
  const st = p.stats;
  const regen = st.get('regen');
  if (regen > 0 && p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + regen * w.mods.healing * DT);

  p.aim = inp.aim;
  p.aimDist = inp.aimDist;
  p.facing = Math.cos(p.aim) >= 0 ? 1 : -1;

  // 걸음
  let slow = 0;
  const sts = p.statuses;
  for (let i = 0; i < sts.length; i++) if (sts[i].id === 'slow' && sts[i].power > slow) slow = sts[i].power;
  if (p.zoneSlowT > 0) {
    p.zoneSlowT -= DT;
    if (p.zoneSlow > slow) slow = p.zoneSlow;
    if (p.zoneSlowT <= 0) p.zoneSlow = 0;
  }
  if (slow > MAX_SLOW) slow = MAX_SLOW;
  const speed = st.get('moveSpeed') * (1 - slow);
  let mx = inp.mx;
  let my = inp.my;
  const ml = Math.hypot(mx, my);
  if (ml > 1) {
    mx /= ml;
    my /= ml;
  }

  const dash = p.charDef.dash;
  if (inp.dash && p.dashT <= 0 && p.dashCharges > 0) {
    if (ml > 0.1) {
      p.dashDx = mx / Math.min(1, ml);
      p.dashDy = my / Math.min(1, ml);
    } else {
      p.dashDx = Math.cos(p.aim);
      p.dashDy = Math.sin(p.aim);
    }
    p.dashT = dash.time;
    p.dashSpeed = dash.dist / Math.max(DT, dash.time);
    p.dashCharges--;
    if (p.iframes < dash.iframes) p.iframes = dash.iframes;
    w.emitShared('dash', p.x, p.y, undefined, undefined, Math.atan2(p.dashDy, p.dashDx), p.slot);
    dispatch(w, p, 'onDash');
  }
  if (p.dashCharges < p.dashMax) {
    p.dashRecharge += DT / Math.max(0.05, dash.cooldown * st.get('dashCooldown'));
    if (p.dashRecharge >= 1) {
      p.dashCharges++;
      p.dashRecharge = p.dashCharges < p.dashMax ? p.dashRecharge - 1 : 0;
    }
  } else {
    p.dashRecharge = 0;
  }

  let dashEnded = false;
  if (p.dashT > 0) {
    p.vx = p.dashDx * p.dashSpeed;
    p.vy = p.dashDy * p.dashSpeed;
    p.dashT -= DT;
    // 0.2초가 틱 열두 번에 딱 떨어지게, 부동소수 찌꺼기는 끝난 것으로 친다
    if (p.dashT <= 1e-6) {
      p.dashT = 0;
      dashEnded = true;
    }
  } else {
    const tx = mx * speed;
    const ty = my * speed;
    const dvx = tx - p.vx;
    const dvy = ty - p.vy;
    const dl = Math.hypot(dvx, dvy);
    const rate = (ml > 0.05 ? speed / ACCEL_TIME : Math.max(speed, 120) / STOP_TIME) * DT;
    if (dl <= rate) {
      p.vx = tx;
      p.vy = ty;
    } else {
      p.vx += (dvx / dl) * rate;
      p.vy += (dvy / dl) * rate;
    }
  }
  p.x += p.vx * DT;
  p.y += p.vy * DT;
  pushOutOfProps(w, p, PLAYER_RADIUS);
  clampToArena(w.arena, p, PLAYER_RADIUS);
  if (dashEnded) {
    // 마지막 틱까지 회피 속도로 가고, 끝나면 걷던 속도로 돌아온다
    p.vx = p.dashDx * speed;
    p.vy = p.dashDy * speed;
    w.emit('dashEnd', p.x, p.y, undefined, undefined, undefined, p.slot);
    dispatch(w, p, 'onDashEnd');
  }
  const amt = speed > 0 ? Math.min(1, Math.hypot(p.vx, p.vy) / speed) : 0;
  p.moveAmt += (amt - p.moveAmt) * 0.3;

  updateWeapon(w, p, inp.fire);
  updateSkills(w, p);

  if (p.activeCd > 0) p.activeCd -= DT;
  if (inp.skill && p.activeCd <= 0) {
    const b = p.build;
    p.activeMaxCd = p.charDef.active.cooldown / (1 + st.get('skillHaste'));
    p.activeCd = p.activeMaxCd;
    p.charDef.active.cast(b.activeCtx);
    dispatch(w, p, 'onActive');
  }
  if (p.build.lists.onTick.length > 0) dispatch(w, p, 'onTick');
}

/** 밤손님 전부를 한 틱 전진. inputs 의 번호는 자리(slot)다 */
export function updatePlayers(w: World, inputs: ReadonlyArray<InputFrame | null | undefined>): void {
  const ps = w.players;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    updateOne(w, p, inputs[p.slot]);
  }
}
