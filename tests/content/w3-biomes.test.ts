/**
 * W3 경 다섯 (docs/plan/enemies.md §10 · §12, docs/plan/story.md §5.4, docs/plan/bosses.md §1).
 * 정의가 설계서대로 섰는지 보고, 그 정의로 실제 싸움터와 무리가 설계서가 말한 대로 짜이는지 돌려 본다:
 * 첫 길목의 암탉 무리, 길목 번호, 울음 끊기 길목의 울음닭, 물려받을 자리(후계란 · 서자), 대장으로만 서는 선소리,
 * 경이 깊을수록 빽빽해지는 무리, 우두머리 길목의 호위, 그리고 다섯 경 어디서도 목표가 끝까지 도는지.
 * 끝 묶음(실제 싸움에서)은 연출가를 돌려 본다: 초경 첫 무리의 대장과 흩어짐, 물려받을 자리, 깊이 깃발(호위 · 정예 마실)과 경의 표.
 */
import '@/content';
import { describe, expect, it } from 'vitest';
import night from '@/i18n/run/night';
import { mix, P } from '@/render/palette';
import { baseRunMods } from '@/sim';
import { composeFlock, spawnFlock } from '@/sim/director';
import type { FlockMember } from '@/sim/director';
import { Biomes, Bosses, Enemies } from '@/sim/registry';
import { FINAL_BOSS, HIDDEN_BOSS } from '@/sim/run';
import { chickenHpMul, flockBudget } from '@/sim/run/scaling';
import { killAll, makeTestWorld, playerCtx, runTicks } from '@/sim/testkit';
import type { BiomeDef, CombatSpec, Enemy, ObjectiveKind, SpawnEntry } from '@/sim/types';
import type { Flock } from '@/sim/internal';
import type { World } from '@/sim/world';

/** 표의 "끝까지" (설계서의 6 = 그 경의 마지막 길목. 정의는 우두머리 길목까지 덮으려고 99 를 쓴다) */
const END = Infinity;
type Row = [enemy: string, cost: number, weight: number, from: number, to: number, role: '' | 'leader' | 'minion'];

interface Plan {
  act: number;
  name: string;
  place: string;
  line: string;
  ground: string;
  jangdan: number;
  ambient: { night: string; fog: string; light: string; depth?: number };
  arena: { w: [number, number]; h: [number, number] };
  props: Array<[string, number]>;
  elites: string[];
  bosses: string[];
  rows: Row[];
  /** 울음 끊기 길목에 서는 닭 (표의 첫 울음 가진 닭) */
  crier: string;
  heir: string[];
}

/** enemies.md §10 의 표를 그대로 옮겼다 */
const PLAN: Record<string, Plan> = {
  chogyeong: {
    act: 1,
    name: '초경',
    place: '닭장 마을',
    line: '개도 자는 시간이다. 닭만 안 잔다.',
    ground: 'yard',
    jangdan: 0,
    ambient: { night: '#0f1524', fog: '#1d2b4a', light: '#e9efff' },
    arena: { w: [1800, 2200], h: [1200, 1400] },
    props: [['ultari', 2.2], ['jipdeomi', 1.5], ['jangdok', 1.5], ['moitong', 0.6], ['sure', 0.4], ['hwaetdae', 0.6], ['geuruteogi', 0.5]],
    elites: ['ijang', 'oebari'],
    bosses: ['saebyeokjabi', 'alhalmeom'],
    rows: [
      ['ureumdak', 3, 2, 1, END, ''],
      ['byeongari', 1, 10, 0, END, 'minion'],
      ['amtak', 3, 6, 0, END, ''],
      ['jangdak', 4, 4, 1, END, ''],
      ['moijumeoni', 3, 4, 1, END, 'minion'],
      ['tojongdak', 2, 3, 2, END, 'minion'],
      ['ssaumdak', 3, 3, 3, END, 'minion'],
      ['ssiamtak', 7, 2, 3, END, 'leader'],
    ],
    crier: 'ureumdak',
    heir: [],
  },
  igyeong: {
    act: 2,
    name: '이경',
    place: '통닭 골목',
    line: '간판은 꺼졌고 기름은 아직 끓는다.',
    ground: 'alley',
    jangdan: 1,
    ambient: { night: '#1e1824', fog: '#472d3d', light: '#f4dbbe' },
    arena: { w: [2200, 2600], h: [1200, 1350] },
    props: [['pojangmacha', 0.9], ['deungrong', 1.6], ['gireumtong', 1.4], ['hwaro', 0.6], ['jangdok', 0.8], ['sure', 0.5]],
    elites: ['jubangjang', 'jeongigui'],
    bosses: ['banban', 'gamasot'],
    rows: [
      ['hogaekkun', 4, 2, 1, END, ''],
      ['dakbal', 1, 10, 0, END, 'minion'],
      ['tongdak', 3, 6, 0, END, 'minion'],
      ['dakdaegari', 3, 5, 0, END, 'leader'],
      ['dakdaegari', 3, 1, 2, END, 'minion'],
      ['alba', 3, 5, 1, END, 'minion'],
      ['yangnyeom', 3, 3, 2, END, ''],
      ['buldak', 2, 3, 2, END, 'minion'],
      ['huraideu', 7, 2, 3, END, ''],
      ['jangdak', 4, 2, 0, END, 'leader'],
      ['moijumeoni', 3, 1, 0, 3, 'minion'],
      ['ssaumdak', 3, 1, 3, END, 'minion'],
    ],
    crier: 'hogaekkun',
    heir: [],
  },
  samgyeong: {
    act: 3,
    name: '삼경',
    place: '알무덤',
    line: '식은 알이 쌓여 있다. 가끔 움직인다.',
    ground: 'hatchery',
    jangdan: 3,
    // 가장 어두운 경: 어둠의 깊이를 따로 적는다(다른 경은 기본 깊이)
    ambient: { night: '#080b14', fog: '#25262a', light: '#eeedec', depth: 0.54 },
    arena: { w: [1900, 2300], h: [1400, 1700] },
    props: [['seoksun', 2.4], ['aldeomi', 1.5], ['dungji', 1.2], ['bawi', 0.9]],
    elites: ['gambyeolsa', 'ssangnan'],
    bosses: ['dalgyalgwisin', 'mujeongran'],
    rows: [
      ['mineolgul', 4, 2, 1, END, ''],
      ['naldalgyal', 1, 10, 0, END, 'minion'],
      ['ppyeodak', 3, 6, 0, END, ''],
      ['goreunal', 2, 3, 1, END, 'minion'],
      ['ttangdak', 3, 3, 1, END, ''],
      ['hugyeran', 4, 2, 2, END, 'minion'],
      ['aljigi', 7, 2, 2, END, 'leader'],
      ['bansuk', 6, 2, 3, END, 'minion'],
      ['jangdak', 4, 3, 0, END, 'leader'],
      ['dakdaegari', 3, 2, 0, END, 'leader'],
      ['moijumeoni', 3, 2, 0, END, 'minion'],
      ['tongdak', 3, 1, 2, END, 'minion'],
    ],
    crier: 'mineolgul',
    heir: ['hugyeran'],
  },
  sagyeong: {
    act: 4,
    name: '사경',
    place: '계림',
    line: '나무도 희고 닭도 희다. 검은 닭은 더 안 보인다.',
    ground: 'grove',
    jangdan: 4,
    ambient: { night: '#18243b', fog: '#8e9bb1', light: '#fbf7ee' },
    arena: { w: [2200, 2600], h: [1400, 1700] },
    props: [['jajak', 3.2], ['ppuri', 0.9], ['geuruteogi', 0.8], ['bawi', 0.6], ['jangseungdol', 0.4], ['sotdae', 0.4]],
    elites: ['hunjang', 'geumgwejigi'],
    bosses: ['huindak', 'ogol'],
    rows: [
      ['hwaechigi', 4, 2, 1, END, ''],
      ['hakdong', 1, 10, 0, END, 'minion'],
      ['yangbandak', 6, 5, 0, END, 'leader'],
      ['ginkkori', 3, 5, 0, END, ''],
      ['seoja', 4, 3, 1, END, 'minion'],
      ['ogolgye', 3, 3, 1, END, 'minion'],
      ['baekbong', 4, 2, 2, END, ''],
      ['howi', 7, 2, 2, END, 'minion'],
      ['ssaumdak', 3, 3, 0, END, 'minion'],
      ['jangdak', 4, 2, 0, END, ''],
      ['tojongdak', 2, 2, 0, END, 'minion'],
      ['ppyeodak', 3, 1, 3, END, 'minion'],
    ],
    crier: 'hwaechigi',
    heir: ['seoja'],
  },
  ogyeong: {
    act: 5,
    name: '오경',
    place: '부상',
    line: '동쪽 끝이다. 더 갈 데가 없다.',
    ground: 'sunroot',
    jangdan: 2,
    ambient: { night: '#230f15', fog: '#584343', light: '#fff1c4' },
    arena: { w: [2000, 2400], h: [1300, 1600] },
    props: [['ppuri', 1.6], ['hwaro', 1.0], ['sotdae', 0.8], ['jangseungdol', 0.6], ['bawi', 0.6], ['hwaetdae', 0.6]],
    elites: ['paru', 'samjokgye'],
    bosses: ['gyeryong', 'gajjabonghwang'],
    rows: [
      ['seonsori', 5, 5, 0, END, 'leader'],
      ['bulti', 1, 10, 0, END, 'minion'],
      ['dwitsori', 2, 6, 0, END, 'minion'],
      ['hwaetbuldak', 4, 4, 0, END, ''],
      ['saetbyeol', 3, 3, 1, END, 'minion'],
      ['sunjangdak', 3, 3, 1, END, 'minion'],
      ['deoldoenyong', 8, 2, 2, END, ''],
      ['haemuri', 8, 2, 3, END, ''],
      ['buldak', 2, 2, 0, END, 'minion'],
      ['ureumdak', 3, 1, 2, END, 'minion'],
      ['hogaekkun', 4, 1, 2, END, 'minion'],
      ['mineolgul', 4, 1, 2, END, 'minion'],
      ['hwaechigi', 4, 1, 2, END, 'minion'],
      ['seoja', 4, 1, 3, END, 'minion'],
      ['ogolgye', 3, 1, 3, END, 'minion'],
    ],
    crier: 'seonsori',
    heir: ['seoja'],
  },
};
const IDS = Object.keys(PLAN);
/** 길목 0–6, 그리고 우두머리 길목(7 · 마지막 경의 끝 우두머리 8) */
const NODES = [0, 1, 2, 3, 4, 5, 6, 7, 8];

function span(s: SpawnEntry): [number, number] {
  if (s.nodes === undefined) return [0, END];
  return [s.nodes[0], s.nodes[1] >= 6 ? END : s.nodes[1]];
}

function rowOf(s: SpawnEntry): Row {
  const [from, to] = span(s);
  return [s.enemy, s.cost, s.weight, from, to, s.role ?? ''];
}

/** 그 경의 싸움터 하나 (연출가는 세워 두고, 무리 짜기는 composeFlock 으로 직접 한다) */
function at(id: string, node = 3, seed = 7, over: Partial<CombatSpec> = {}) {
  const act = PLAN[id].act;
  return makeTestWorld({ seed, spec: { biomeId: id, act, nodeIndex: node, budget: flockBudget(act, node, baseRunMods(), 1), ...over } });
}

function setNode(world: World, node: number): void {
  (world.spec as CombatSpec).nodeIndex = node;
}

/** 그 길목에서 대장으로 · 졸개로 설 수 있는 닭 */
function allowed(id: string, node: number): { lead: Set<string>; follow: Set<string> } {
  const lead = new Set<string>();
  const follow = new Set<string>();
  for (const [enemy, , , from, to, role] of PLAN[id].rows) {
    if (node < from || node > to) continue;
    if (role !== 'minion' && Enemies.get(enemy).noLeader !== true) lead.add(enemy);
    if (role !== 'leader') follow.add(enemy);
  }
  return { lead, follow };
}

describe('W3 경: 설계서대로 섰다', () => {
  for (const id of IDS) {
    it(`${id}: 이름 · 곳 · 바닥 · 장단 · 빛 · 싸움터 · 소품 · 정예 · 우두머리`, () => {
      const plan = PLAN[id];
      const d: BiomeDef = Biomes.get(id);
      expect(d.act).toBe(plan.act);
      expect(d.name.ko).toBe(plan.name);
      expect(d.place.ko).toBe(plan.place);
      expect(d.ground).toBe(plan.ground);
      expect(d.jangdan).toBe(plan.jangdan);
      expect(d.ambient).toEqual(plan.ambient);
      expect(d.arena).toEqual(plan.arena);
      expect(d.props.map((p) => [p.prop, p.density])).toEqual(plan.props);
      expect(d.elites).toEqual(plan.elites);
      for (const e of d.elites) expect(Enemies.get(e).tier).toBe('elite');
      expect(d.bosses).toEqual(plan.bosses);
    });

    it(`${id}: 무리 표가 설계서의 표와 같다 (차례까지)`, () => {
      const plan = PLAN[id];
      const d = Biomes.get(id);
      expect(d.spawns.map(rowOf)).toEqual(plan.rows);
      for (const s of d.spawns) expect(Enemies.has(s.enemy), s.enemy).toBe(true);
      const heirs = d.spawns.filter((s) => s.rank === 'heir').map((s) => s.enemy);
      expect(heirs).toEqual(plan.heir);
    });
  }

  it('빛은 이름 있는 색과 그 섞음이다 (설계서의 값과 같은 색)', () => {
    expect(Biomes.get('chogyeong').ambient).toEqual({ night: P.night, fog: P.indigo, light: P.moon });
    expect(Biomes.get('igyeong').ambient).toEqual({ night: mix(P.night, P.glaze, 0.1), fog: mix(P.indigo, P.glaze, 0.3), light: mix(P.paperLit, P.persimmon, 0.18) });
    expect(Biomes.get('samgyeong').ambient.light).toBe(mix(P.moon, P.henWhite, 0.5));
    expect(Biomes.get('ogyeong').ambient.light).toBe(P.dawnHot);
    // 다섯 경의 밤빛이 다 다르다
    expect(new Set(IDS.map((id) => Biomes.get(id).ambient.night)).size).toBe(5);
    expect(new Set(IDS.map((id) => Biomes.get(id).ground)).size).toBe(5);
  });

  it('경마다 이름표 아래 한 줄은 이야기 문서 5.4 의 글이고, 끝없는 밤의 여섯째 경부터는 한 바퀴 돈 줄을 쓴다', () => {
    for (const id of IDS) {
      const line = Biomes.get(id).line?.ko;
      expect(line, id).toBe(PLAN[id].line);
      expect([...(line ?? '')].length, id).toBeLessThanOrEqual(34);
    }
    // 끝없는 밤: 지도는 6경부터 경의 한 줄 대신 이 줄을 쓴다 (src/ui/screens/run/overlays/Map.tsx)
    expect(night.map.act.lap).toBe('밤이 한 바퀴 돌았다. 닭은 그새 더 사나워졌다.');
    expect([...night.map.act.lap].length).toBeLessThanOrEqual(34);
  });

  it('우두머리: 그 경의 것만 두고, 끝 우두머리(첫닭)와 숨은 우두머리(어미)는 판이 따로 잇는다', () => {
    for (const id of IDS) {
      const d = Biomes.get(id);
      expect(d.bosses).not.toContain(FINAL_BOSS);
      expect(d.bosses).not.toContain(HIDDEN_BOSS);
      // 연출가가 우두머리 id 없이 우두머리 싸움을 열면 첫 우두머리를 쓴다: 그것은 이미 있어야 한다
      expect(Bosses.has(d.bosses[0]), d.bosses[0]).toBe(true);
      for (const b of d.bosses) if (Bosses.has(b)) expect(Bosses.get(b).act, b).toBe(d.act);
    }
  });

  it('판은 경마다 제 무대를 고른다 (경 하나에 무대 하나)', () => {
    for (const id of IDS) {
      const mine = Biomes.all().filter((b) => b.act === PLAN[id].act);
      expect(mine.map((b) => b.id)).toContain(id);
    }
  });
});

describe('W3 경: 싸움터', () => {
  for (const id of IDS) {
    it(`${id}: 그 경의 바닥 · 크기 · 소품으로 서고, 우두머리 싸움은 소품을 덜 놓는다`, () => {
      const plan = PLAN[id];
      const kinds = new Set(plan.props.map(([p]) => p));
      let fight = 0;
      let boss = 0;
      let want = 0;
      for (let seed = 1; seed <= 6; seed++) {
        const { world } = makeTestWorld({ seed, props: true, spec: { biomeId: id, act: plan.act } });
        const a = world.arena;
        expect(a.biomeId).toBe(id);
        expect(a.ground).toBe(plan.ground);
        expect(a.w).toBeGreaterThanOrEqual(plan.arena.w[0]);
        expect(a.w).toBeLessThanOrEqual(plan.arena.w[1]);
        expect(a.h).toBeGreaterThanOrEqual(plan.arena.h[0]);
        expect(a.h).toBeLessThanOrEqual(plan.arena.h[1]);
        for (const p of world.props) expect(kinds.has(p.defId), p.defId).toBe(true);
        // 밤손님이 서는 자리 둘레는 비어 있다
        for (const p of world.props) expect(Math.hypot(p.x, p.y)).toBeGreaterThan(200);
        fight += world.props.length;
        want += (plan.props.reduce((s, [, d]) => s + d, 0) * a.w * a.h) / 1e6;
        const b = makeTestWorld({ seed, props: true, spec: { biomeId: id, act: plan.act, kind: 'boss', objective: 'boss', nodeIndex: 7 } });
        boss += b.world.props.length;
      }
      // 빽빽한 자리는 건너뛰므로 다 놓이지는 않지만, 절반 넘게는 놓인다
      expect(fight).toBeGreaterThan(want * 0.5);
      expect(fight).toBeLessThanOrEqual(Math.ceil(want) + 6 * plan.props.length);
      expect(boss).toBeLessThan(fight * 0.6);
      expect(boss).toBeGreaterThan(0);
    });
  }
});

describe('W3 경: 무리 짜기', () => {
  it('초경 첫 길목: 대장은 늘 암탉이고, 무리는 암탉과 병아리뿐이다', () => {
    const { world } = at('chogyeong', 0);
    const budget = flockBudget(1, 0, baseRunMods(), 1);
    let chicks = 0;
    for (let i = 0; i < 300; i++) {
      const f = composeFlock(world, budget);
      expect(f[0].enemy).toBe('amtak');
      for (const m of f) expect(['amtak', 'byeongari']).toContain(m.enemy);
      chicks += f.filter((m) => m.enemy === 'byeongari').length;
    }
    expect(chicks).toBeGreaterThan(150);
  });

  for (const id of IDS) {
    it(`${id}: 길목마다 표의 nodes 와 role 대로만 나온다 (우두머리 길목의 호위 무리도 짤 수 있다)`, () => {
      const { world } = at(id);
      const plan = PLAN[id];
      const seen = new Set<string>();
      for (const node of NODES) {
        setNode(world, node);
        const ok = allowed(id, node);
        const budget = flockBudget(plan.act, node, baseRunMods(), 1);
        for (let i = 0; i < 160; i++) {
          const f = composeFlock(world, budget);
          expect(f.length, `${id} 길목 ${node}`).toBeGreaterThan(0);
          expect(ok.lead.has(f[0].enemy), `${id} 길목 ${node} 대장 ${f[0].enemy}`).toBe(true);
          for (const m of f.slice(1)) expect(ok.follow.has(m.enemy), `${id} 길목 ${node} 졸개 ${m.enemy}`).toBe(true);
          for (const m of f) seen.add(m.enemy);
        }
      }
      // 표에 적은 닭은 다 한 번은 나온다
      for (const [enemy] of plan.rows) expect(seen.has(enemy), `${id}: ${enemy}`).toBe(true);
    });
  }

  it('오경: 선소리는 대장으로만 선다', () => {
    const { world } = at('ogyeong');
    let led = 0;
    let n = 0;
    for (const node of NODES) {
      setNode(world, node);
      for (let i = 0; i < 200; i++, n++) {
        const f = composeFlock(world, flockBudget(5, node, baseRunMods(), 1));
        if (f[0].enemy === 'seonsori') led++;
        for (const m of f.slice(1)) expect(m.enemy).not.toBe('seonsori');
      }
    }
    expect(led / n).toBeGreaterThan(0.25);
  });

  it('경이 깊을수록 무리가 빽빽하고 단단하다 (같은 길목끼리 견주어)', () => {
    for (const node of [0, 1, 2, 3, 4, 5, 6, 7]) {
      let heads = 0;
      let hp = 0;
      for (const id of IDS) {
        const plan = PLAN[id];
        const { world } = at(id, node, 11);
        let h = 0;
        let raw = 0;
        const N = 300;
        for (let i = 0; i < N; i++) {
          for (const m of composeFlock(world, flockBudget(plan.act, node, baseRunMods(), 1))) {
            h += m.count;
            raw += m.count * Enemies.get(m.enemy).hp;
          }
        }
        const meanHeads = h / N;
        const meanHp = (raw / N) * chickenHpMul(plan.act, node, baseRunMods(), 1);
        expect(meanHeads, `${id} 길목 ${node} 머릿수`).toBeGreaterThan(heads);
        expect(meanHp, `${id} 길목 ${node} 체력`).toBeGreaterThan(hp * 1.3);
        heads = meanHeads;
        hp = meanHp;
      }
    }
  });
});

/**
 * who 가 졸개의 둘째 종류로 든 무리를 짤 때까지 짠다. 짠 차례대로면 who 는 서열 1 이 아니다 —
 * 그래도 서열 1 에 서면 rank 'heir' 가 올린 것이다.
 */
function flockWith(world: World, budget: number, who: string): FlockMember[] {
  for (let i = 0; i < 4000; i++) {
    const f = composeFlock(world, budget);
    if (f.length > 2 && f[0].enemy !== who && f[1].enemy !== who && f.slice(2).some((m) => m.enemy === who)) return f;
  }
  throw new Error(`${who} 이(가) 든 무리를 짜지 못했다`);
}

describe('W3 경: 물려받을 자리 (rank heir)', () => {
  it('삼경: 후계란은 대장 바로 아래에 서고, 대장이 쓰러지면 깨어나 대장을 물려받는다', () => {
    const { world, player } = at('samgyeong', 3);
    const f = flockWith(world, flockBudget(3, 3, baseRunMods(), 1), 'hugyeran');
    // 후계란이 졸개의 둘째 종류로 뽑혀도 서열 1 로 올라온다
    const flock = spawnFlock(world, f, 600, 0, false)!;
    const egg = flock.members[1];
    expect(egg.defId).toBe('hugyeran');
    expect(egg.rank).toBe(1);
    runTicks(world, 100);
    const head = flock.members[0];
    expect(head.leader).toBe(true);
    expect(egg.data.hg_state ?? 0).toBe(0);
    playerCtx(player).hit(head, { damage: head.hp + 1, raw: true });
    expect(head.dead).toBe(true);
    runTicks(world, 60 * 4, {}, () => egg.leader);
    expect(egg.dead).toBe(false);
    expect(egg.leader).toBe(true);
    runTicks(world, 60 * 1.5);
    expect(egg.data.hg_state).toBe(2);
  });

  for (const id of ['sagyeong', 'ogyeong']) {
    it(`${id}: 서자는 대장 바로 아래에 서고, 대장이 쓰러지면 물려받는다`, () => {
      const node = 4;
      const { world, player } = at(id, node);
      const f = flockWith(world, flockBudget(PLAN[id].act, node, baseRunMods(), 1), 'seoja');
      const flock = spawnFlock(world, f, 600, 0, false)!;
      const seoja = flock.members[1];
      expect(seoja.defId).toBe('seoja');
      expect(seoja.rank).toBe(1);
      runTicks(world, 100);
      const head = flock.members[0];
      const hp = seoja.maxHp;
      playerCtx(player).hit(head, { damage: head.hp + 1, raw: true });
      runTicks(world, 60 * 4, {}, () => seoja.leader || seoja.dead);
      expect(seoja.leader).toBe(true);
      // 물려받은 닭은 체력 ×1.5
      expect(seoja.maxHp).toBeCloseTo(hp * 1.5, 3);
    });
  }
});

describe('W3 경: 울음 끊기 길목', () => {
  for (const id of IDS) {
    it(`${id}: ${PLAN[id].crier} 가 무리를 이끌고 서서 운다`, () => {
      const plan = PLAN[id];
      const { world } = at(id, 4, 5, { objective: 'silence' as ObjectiveKind });
      const criers = world.enemies.filter((e) => (e as Enemy & { crier: boolean }).crier);
      expect(criers.length).toBeGreaterThanOrEqual(3);
      for (const c of criers) {
        expect(c.defId).toBe(plan.crier);
        expect(c.leader).toBe(true);
        expect(Enemies.get(c.defId).attacks?.some((a) => a.kind === 'crow')).toBe(true);
      }
      // 서서 운다: 울음을 모으기 시작하는 닭이 나온다
      runTicks(world, 60 * 12, {}, () => world.enemies.some((e) => e.crowing));
      expect(world.enemies.some((e) => e.crowing && e.defId === plan.crier)).toBe(true);
    });
  }
});

describe('W3 경: 다섯 경 어디서도 목표가 끝까지 돈다 (비거나 막힌 경이 없다)', () => {
  const OBJ: Array<{ objective: ObjectiveKind; kind: CombatSpec['kind']; node: number }> = [
    { objective: 'purge', kind: 'fight', node: 1 },
    { objective: 'silence', kind: 'fight', node: 4 },
    { objective: 'hunt', kind: 'hunt', node: 5 },
  ];
  for (const id of IDS) {
    it(`${id}: 섬멸 · 울음 끊기 · 사냥`, () => {
      const plan = PLAN[id];
      for (const o of OBJ) {
        const { world, log, player } = makeTestWorld({
          seed: 3,
          idle: false,
          props: true,
          spec: { biomeId: id, act: plan.act, nodeIndex: o.node, kind: o.kind, objective: o.objective, budget: flockBudget(plan.act, o.node, baseRunMods(), 1) },
        });
        const kinds = new Set<string>();
        let killed = 0;
        for (let s = 0; s < 400 && !log.cleared; s++) {
          runTicks(world, 30, {}, () => log.cleared);
          player.hp = player.maxHp;
          for (const e of world.enemies) if (!e.dead && e.spawnT <= 0) kinds.add(e.defId);
          killed += killAll(world, 0);
        }
        expect(log.cleared, `${id} ${o.objective}`).toBe(true);
        expect(killed, `${id} ${o.objective}`).toBeGreaterThan(3);
        // 그 경의 닭이 나왔다: 무리는 표의 닭이 이끌고, 사냥감은 그 경의 정예다
        const own = new Set([...plan.rows.map(([e]) => e), ...plan.elites]);
        expect([...kinds].filter((k) => own.has(k)).length, `${id} ${o.objective}`).toBeGreaterThan(1);
        if (o.objective === 'hunt') expect([...kinds].some((k) => plan.elites.includes(k)), `${id} 사냥감`).toBe(true);
        if (o.objective === 'silence') expect(kinds.has(plan.crier)).toBe(true);
      }
    });
  }
});

/** 연출가를 돌리는 싸움 하나 (밤손님은 맞지 않는다) */
function live(id: string, node: number, seed: number, over: Partial<CombatSpec> = {}) {
  const plan = PLAN[id];
  const mods = over.mods ?? baseRunMods();
  const made = makeTestWorld({
    seed,
    idle: false,
    spec: { biomeId: id, act: plan.act, nodeIndex: node, objective: 'purge', budget: flockBudget(plan.act, node, mods, 1), ...over, mods },
  });
  made.player.iframes = 1e9;
  return made;
}

const ready = (f: Flock): boolean => f.members.length > 0 && f.members.every((m) => m.spawnT <= 0);

describe('W3 경: 실제 싸움에서', () => {
  it('초경 첫 길목: 연출가가 낸 무리는 암탉이 이끌고, 그 암탉을 쓰러뜨리면 병아리가 흩어진다', () => {
    const { world, player } = live('chogyeong', 0, 4);
    const chicksOf = (f: Flock) => f.members.filter((m) => !m.dead && m.defId === 'byeongari');
    runTicks(world, 60 * 30, {}, () => world.flocks.some((f) => ready(f) && chicksOf(f).length >= 3));
    for (const f of world.flocks) {
      expect(f.members[0].defId).toBe('amtak');
      expect(f.members[0].leader).toBe(true);
      for (const m of f.members) expect(['amtak', 'byeongari']).toContain(m.defId);
    }
    const flock = world.flocks.find((f) => ready(f) && chicksOf(f).length >= 3)!;
    const chicks = chicksOf(flock);
    const gap = (): number => chicks.reduce((s, c) => s + Math.hypot(c.x - player.x, c.y - player.y), 0) / chicks.length;
    // 대장이 서 있는 동안 병아리는 몰려온다
    const far = gap();
    runTicks(world, 60);
    expect(gap()).toBeLessThan(far);
    // 대장을 쏘면 무리가 흩어진다 (기절 0.8초 뒤 달아난다)
    playerCtx(player).hit(flock.members[0], { damage: flock.members[0].hp + 1, raw: true });
    runTicks(world, 55);
    const near = gap();
    runTicks(world, 90);
    expect(gap() - near).toBeGreaterThan(60);
  });

  const HEIRS: Array<[string, string]> = [
    ['samgyeong', 'hugyeran'],
    ['sagyeong', 'seoja'],
    ['ogyeong', 'seoja'],
  ];
  for (const [id, who] of HEIRS) {
    it(`${id}: 연출가가 낸 무리에서 ${who} 는 대장 바로 아래(서열 1)에 선다${id === 'ogyeong' ? ' · 선소리는 대장으로만 선다' : ''}`, () => {
      let heirs = 0;
      let leads = 0;
      for (let seed = 1; seed <= 16 && heirs < 3; seed++) {
        const { world } = live(id, 3 + (seed % 4), seed);
        const seen = new Set<Flock>();
        for (let s = 0; s < 40 && !world.combat.cleared; s++) {
          runTicks(world, 45);
          for (const f of world.flocks) {
            if (seen.has(f) || !ready(f)) continue;
            seen.add(f);
            const k = f.members.findIndex((m) => m.defId === who);
            if (k > 0) {
              heirs++;
              expect(k, f.members.map((m) => m.defId).join(' ')).toBe(1);
              expect(f.members[1].rank).toBe(1);
            }
            for (const [i, m] of f.members.entries()) {
              if (m.defId !== 'seonsori') continue;
              leads++;
              expect(i).toBe(0);
              expect(m.leader).toBe(true);
            }
          }
          killAll(world, 0);
        }
      }
      expect(heirs, `${id}: ${who} 이(가) 든 무리`).toBeGreaterThan(0);
      if (id === 'ogyeong') expect(leads).toBeGreaterThan(3);
    });
  }

  for (const id of IDS) {
    it(`${id}: 우두머리 호위(깊이 10)는 우두머리 길목에서도 이 경의 표로 대장 있는 무리를 짠다`, () => {
      const plan = PLAN[id];
      const mods = baseRunMods();
      mods.flags.bossEscort = true;
      const { world } = live(id, 7, 2, { kind: 'boss', objective: 'boss', bossId: plan.bosses[0], mods });
      const d = world.director!;
      runTicks(world, 60 * 45, {}, () => d.escorts.size > 0);
      expect(d.escorts.size, id).toBe(1);
      const f = [...d.escorts][0];
      const ok = allowed(id, 7);
      expect(f.members.length).toBeGreaterThan(1);
      expect(f.members[0].leader).toBe(true);
      expect(ok.lead.has(f.members[0].defId), f.members[0].defId).toBe(true);
      for (const m of f.members.slice(1)) expect(ok.follow.has(m.defId), m.defId).toBe(true);
      // 길목 1 부터 나오는 닭(설계서의 [1, 6] 줄)도 우두머리 길목의 호위에 든다: nodes 의 끝이 6 이면 빠진다
      const late = new Set(plan.rows.map(([e]) => e).filter((e) => plan.rows.every(([o, , , from]) => o !== e || from >= 1)));
      let lateSeen = 0;
      for (let i = 0; i < 60; i++) for (const m of composeFlock(world, flockBudget(plan.act, 3, mods, 1))) if (late.has(m.enemy)) lateSeen++;
      expect(lateSeen).toBeGreaterThan(5);
    });
  }

  for (const id of IDS) {
    it(`${id}: 정예 마실(깊이 13)은 이 경의 정예가 대장으로 무리를 끌고 온다`, () => {
      const plan = PLAN[id];
      const mods = baseRunMods();
      mods.flags.eliteRaid = true;
      const { world } = live(id, 3, 5, { mods });
      let raid: Enemy | null = null;
      for (let s = 0; s < 80 && raid === null && !world.combat.cleared; s++) {
        runTicks(world, 30);
        raid = world.enemies.find((e) => !e.dead && e.elite && e.spawnT <= 0) ?? null;
        if (raid === null) killAll(world, 0);
      }
      expect(raid, id).not.toBeNull();
      expect(plan.elites).toContain(raid!.defId);
      expect(raid!.leader).toBe(true);
    });
  }
});
