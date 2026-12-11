import { describe, expect, it } from 'vitest';
import '@/content';
import { ko, t } from '@/i18n/ko';
import type { UiKey } from '@/i18n/ko';
import { accountLevelInfo, accountXpAt } from '@/meta/account';
import type { MapNode, NodeKind } from '@/sim/types';
import { tx } from '@/i18n';
import { Bosses, Mutators } from '@/sim/registry';
import {
  accountLegs,
  bossIdsOf,
  bossNodeName,
  brushPath,
  choiceOrder,
  clock,
  conditionalLines,
  countAt,
  countDuration,
  depthOpenedTip,
  isAnyKey,
  layoutMap,
  legAt,
  linkState,
  pickLine,
  resultsTimeline,
} from '@/ui/screens/run/overlays/night/logic';
import type { KeyLike, LineFacts } from '@/ui/screens/run/overlays/night/logic';

/** 3행 × 4열 + 우두머리 하나. 열마다 아래 열의 이웃으로 이어진다 */
function sampleMap(): MapNode[] {
  const nodes: MapNode[] = [];
  const kinds: NodeKind[] = ['fight', 'shop', 'rest', 'event', 'chest', 'hunt'];
  let id = 0;
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 3; row++) nodes.push({ id: id++, kind: kinds[(col + row) % kinds.length]!, col, row, next: [], visited: false });
  }
  const boss: MapNode = { id: id, kind: 'boss', col: 4, row: 1, next: [], visited: false, bossId: 'saebyeokjabi' };
  nodes.push(boss);
  for (const n of nodes) {
    if (n.kind === 'boss') continue;
    if (n.col === 3) n.next = [boss.id];
    else n.next = nodes.filter((m) => m.col === n.col + 1 && Math.abs(m.row - n.row) <= 1).map((m) => m.id);
  }
  return nodes;
}

const key = (k: string, more: Partial<KeyLike> = {}): KeyLike => ({ key: k, repeat: false, altKey: false, ctrlKey: false, metaKey: false, defaultPrevented: false, ...more });

describe('길목 지도의 자리 (layoutMap)', () => {
  const nodes = sampleMap();

  it('모든 길목이 여백 안에 선다', () => {
    for (const axis of ['across', 'up'] as const) {
      const [w, h] = axis === 'across' ? [1000, 420] : [340, 620];
      const pad = 30;
      const lay = layoutMap(nodes, w, h, axis, pad);
      for (const n of nodes) {
        const s = lay.spots.get(n.id)!;
        expect(s.x).toBeGreaterThanOrEqual(pad * 0.5);
        expect(s.x).toBeLessThanOrEqual(w - pad * 0.5);
        expect(s.y).toBeGreaterThanOrEqual(pad * 0.5);
        expect(s.y).toBeLessThanOrEqual(h - pad * 0.5);
      }
    }
  });

  it('굴 어귀가 맨 앞, 열이 차례로, 우두머리가 맨 끝에 가운데 줄로 선다', () => {
    const lay = layoutMap(nodes, 1000, 420, 'across', 30);
    const xOfCol = (c: number): number => Math.max(...nodes.filter((n) => n.col === c).map((n) => lay.spots.get(n.id)!.x));
    expect(lay.start.x).toBeLessThan(Math.min(...nodes.filter((n) => n.col === 0).map((n) => lay.spots.get(n.id)!.x)));
    for (let c = 1; c <= 4; c++) expect(xOfCol(c)).toBeGreaterThan(xOfCol(c - 1));
    const boss = lay.spots.get(nodes.find((n) => n.kind === 'boss')!.id)!;
    expect(boss.y).toBeCloseTo(210, 5);
    expect(lay.start.y).toBeCloseTo(210, 5);
  });

  it('세운 지도는 아래에서 위로 간다', () => {
    const lay = layoutMap(nodes, 340, 620, 'up', 30);
    const boss = lay.spots.get(nodes.find((n) => n.kind === 'boss')!.id)!;
    expect(lay.start.y).toBeGreaterThan(boss.y);
    expect(lay.start.x).toBeCloseTo(170, 5);
  });

  it('같은 지도는 같은 자리에 놓인다', () => {
    const a = layoutMap(nodes, 800, 400, 'across', 20);
    const b = layoutMap(nodes, 800, 400, 'across', 20);
    expect([...a.spots.entries()]).toEqual([...b.spots.entries()]);
  });
});

describe('붓 길 (brushPath)', () => {
  it('닫힌 윤곽 하나를 돌려준다', () => {
    const d = brushPath({ x: 0, y: 0 }, { x: 100, y: 40 }, 8, 3);
    expect(d.startsWith('M')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
    expect(d).not.toContain('NaN');
  });
  it('같은 씨앗이면 같은 획, 길이가 없으면 긋지 않는다', () => {
    expect(brushPath({ x: 0, y: 0 }, { x: 50, y: 50 }, 6, 9)).toBe(brushPath({ x: 0, y: 0 }, { x: 50, y: 50 }, 6, 9));
    expect(brushPath({ x: 5, y: 5 }, { x: 5, y: 5 }, 6, 9)).toBe('');
  });
});

describe('고르는 차례와 길의 처지', () => {
  it('숫자 키는 위의 길목부터 (없는 id 는 뺀다)', () => {
    const nodes = sampleMap();
    expect(choiceOrder(nodes, [2, 0, 1, 99])).toEqual([0, 1, 2]);
  });

  it('출발 전: 첫 열로 가는 길만 열려 있고 나머지는 앞길이다', () => {
    const nodes = sampleMap();
    expect(linkState(null, nodes[0]!, -1, nodes)).toBe('open');
    expect(linkState(nodes[0]!, nodes[3]!, -1, nodes)).toBe('ahead');
  });

  it('지나온 길 · 지금 고를 길 · 못 가게 된 길 · 앞길', () => {
    const nodes = sampleMap();
    nodes[1]!.visited = true;
    nodes[4]!.visited = true;
    const at = 4; // 1열 가운데
    expect(linkState(null, nodes[1]!, at, nodes)).toBe('walked');
    expect(linkState(null, nodes[0]!, at, nodes)).toBe('behind');
    expect(linkState(nodes[1]!, nodes[4]!, at, nodes)).toBe('walked');
    expect(linkState(nodes[4]!, nodes[7]!, at, nodes)).toBe('open');
    // 같은 열의 옆 길목에서 나가는 길은 이제 못 간다
    expect(linkState(nodes[3]!, nodes[6]!, at, nodes)).toBe('behind');
    expect(linkState(nodes[0]!, nodes[3]!, at, nodes)).toBe('behind');
    expect(linkState(nodes[7]!, nodes[10]!, at, nodes)).toBe('ahead');
  });
});

describe('시간과 세기', () => {
  it('clock: 분:초, 한 시간이 넘으면 시:분:초', () => {
    expect(clock(0)).toBe('0:00');
    expect(clock(65.9)).toBe('1:05');
    expect(clock(3723)).toBe('1:02:03');
    expect(clock(-4)).toBe('0:00');
  });

  it('countAt: 0 에서 시작해 끝에 목표에 닿고, 줄지 않는다', () => {
    const d = countDuration(1840);
    expect(countAt(1840, 0, d)).toBe(0);
    expect(countAt(1840, -100, d)).toBe(0);
    expect(countAt(1840, d, d)).toBe(1840);
    let prev = 0;
    for (let ms = 0; ms <= d; ms += 37) {
      const v = countAt(1840, ms, d);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
  });

  it('countDuration: 없으면 0, 많아도 1.4초를 넘지 않는다', () => {
    expect(countDuration(0)).toBe(0);
    expect(countDuration(10)).toBeGreaterThan(0);
    expect(countDuration(10_000_000)).toBeLessThanOrEqual(1400);
  });
});

describe('밤눈 막대 (accountLegs · legAt)', () => {
  it('단계가 그대로면 막대 하나가 조금 찬다', () => {
    const base = accountXpAt(2);
    const legs = accountLegs(base, base + 1);
    expect(legs).toHaveLength(1);
    expect(legs[0]!.level).toBe(2);
    expect(legs[0]!.to).toBeGreaterThan(legs[0]!.from);
  });

  it('단계를 넘으면 끝까지 찬 뒤 다음 단계의 빈 막대에서 다시 찬다', () => {
    const before = accountXpAt(3) - 1;
    const after = accountXpAt(3) + 1;
    const legs = accountLegs(before, after);
    expect(legs.map((l) => l.level)).toEqual([2, 3]);
    expect(legs[0]!.to).toBe(1);
    expect(legs[1]!.from).toBe(0);
    expect(accountLevelInfo(after).level).toBe(3);
  });

  it('legAt: 처음에는 시작 자리, 다 지나면 마지막 막대의 끝', () => {
    const legs = [
      { level: 1, from: 0.5, to: 1 },
      { level: 2, from: 0, to: 0.3 },
    ];
    expect(legAt(legs, 0, 500)).toEqual({ index: 0, fill: 0.5 });
    expect(legAt(legs, -50, 500).fill).toBe(0.5);
    const mid = legAt(legs, 750, 500);
    expect(mid.index).toBe(1);
    expect(mid.fill).toBeGreaterThan(0);
    expect(mid.fill).toBeLessThan(0.3);
    expect(legAt(legs, Infinity, 500)).toEqual({ index: 1, fill: 0.3 });
  });

  it('resultsTimeline: 깃털 → 밤눈 → 도장 차례이고 끝이 가장 늦다', () => {
    const tl = resultsTimeline(1200, 2, 4);
    expect(tl.featherAt).toBeLessThan(tl.eyeAt);
    expect(tl.eyeAt).toBeLessThan(tl.stampAt);
    expect(tl.end).toBe(tl.stampAt + 4 * tl.stampMs);
    expect(resultsTimeline(0, 1, 0).end).toBeLessThan(tl.end);
  });
});

describe('결과의 마른 한 줄 (pickLine)', () => {
  const lost = (over: Partial<LineFacts['result']> = {}, byBoss = false): LineFacts => ({
    won: false,
    result: { act: 2, time: 600, kills: 200, killedBy: 'hen', level: 9, ...over },
    depth: 0,
    byBoss,
  });

  it('같은 판이면 같은 줄이다', () => {
    expect(pickLine(lost(), null)).toBe(pickLine(lost(), null));
  });

  it('바로 앞에 나온 줄은 다시 고르지 않는다', () => {
    for (let k = 0; k < 40; k++) {
      const f = lost({ kills: k * 13, time: 300 + k });
      const first = pickLine(f, null);
      expect(pickLine(f, first)).not.toBe(first);
    }
  });

  it('조건 붙은 줄은 조건이 맞을 때만', () => {
    expect(conditionalLines(lost())).toEqual([]);
    expect(conditionalLines(lost({ act: 1, time: 90 }))).toContain('d9');
    expect(conditionalLines(lost({}, true))).toContain('d10');
    expect(conditionalLines(lost({ act: 5 }))).toContain('d11');
    expect(conditionalLines(lost({ kills: 1000 }))).toContain('d12');
    expect(conditionalLines({ ...lost(), won: true, depth: 0 })).toEqual([]);
    expect(conditionalLines({ ...lost(), won: true, depth: 2 })).toEqual(['w6']);
  });

  it('고른 줄은 진 판이면 새벽 줄, 지킨 판이면 지킨 밤 줄이고 사전에 있다', () => {
    for (let k = 0; k < 30; k++) {
      const d = pickLine(lost({ kills: k * 77, act: 1 + (k % 6), time: 60 + k * 31 }, k % 2 === 0), null);
      expect(d.startsWith('d')).toBe(true);
      expect(t(`night.results.dawn.${d}` as UiKey)).not.toBe(`night.results.dawn.${d}`);
      const w = pickLine({ ...lost({ kills: k }), won: true, depth: k % 3 }, null);
      expect(w.startsWith('w')).toBe(true);
      expect(t(`night.results.win.${w}` as UiKey)).not.toBe(`night.results.win.${w}`);
    }
  });
});

describe('아무 키나 (isAnyKey)', () => {
  it('글쇠와 숫자, 단추 밖의 Enter·Space 는 넘긴다', () => {
    expect(isAnyKey(key('x'), false)).toBe(true);
    expect(isAnyKey(key('7'), false)).toBe(true);
    expect(isAnyKey(key('Enter'), false)).toBe(true);
    expect(isAnyKey(key(' '), false)).toBe(true);
  });
  it('더 보기·뒤로·바꿈 키·기능 키·되풀이·이미 쓰인 누름은 넘기지 않는다', () => {
    for (const k of ['Tab', 'Escape', 'Shift', 'Control', 'Alt', 'Meta', 'F5', 'F12']) expect(isAnyKey(key(k), false)).toBe(false);
    expect(isAnyKey(key('x', { repeat: true }), false)).toBe(false);
    expect(isAnyKey(key('x', { ctrlKey: true }), false)).toBe(false);
    expect(isAnyKey(key('w', { defaultPrevented: true }), false)).toBe(false);
  });
  it('단추 위의 Enter·Space 는 단추가 받는다', () => {
    expect(isAnyKey(key('Enter'), true)).toBe(false);
    expect(isAnyKey(key(' '), true)).toBe(false);
    expect(isAnyKey(key('x'), true)).toBe(true);
  });
});

describe('밤길 덧판의 말 (night.ts)', () => {
  it('길목의 갈래마다 이름과 한 줄이 있다', () => {
    const kinds: NodeKind[] = ['fight', 'hunt', 'event', 'shop', 'rest', 'chest', 'boss'];
    for (const k of kinds) {
      expect(ko.night.map.kind[k as keyof typeof ko.night.map.kind]).toBeTruthy();
      if (k !== 'fight') expect(ko.night.map.line[k as keyof typeof ko.night.map.line]).toBeTruthy();
    }
    for (const o of ['purge', 'survive', 'silence'] as const) {
      expect(ko.night.map.objective[o]).toBeTruthy();
      expect(ko.night.map.line[o]).toBeTruthy();
    }
  });

  it('경마다 지도 머리의 한 줄이 있다', () => {
    for (const a of ['a1', 'a2', 'a3', 'a4', 'a5', 'lap'] as const) expect(ko.night.map.act[a]).toBeTruthy();
  });

  it('결과의 도장 글은 인장에 들어갈 만큼 짧다 (4자 이하)', () => {
    for (const s of Object.values(ko.night.results.seal)) expect([...s].length).toBeLessThanOrEqual(4);
    expect([...ko.night.results.again].length).toBeLessThanOrEqual(4);
    expect([...ko.night.pause.resume].length).toBeLessThanOrEqual(4);
    expect([...ko.night.pause.giveUpYes].length).toBeLessThanOrEqual(4);
  });
});

describe('망루: 우두머리 둘이면 지도의 우두머리 길목에 둘 다 보인다', () => {
  it('scout ≥ 1 이면 두 이름을 잇고, 모르는 쪽은 「우두머리」로 남긴다', () => {
    const [a, b] = Bosses.all().filter((d) => d.act === 1);
    const kind = '우두머리';
    const never = (): boolean => false;
    expect(bossIdsOf({ bossId: a.id })).toEqual([a.id]);
    expect(bossIdsOf({ bossId: a.id, bossNext: b.id })).toEqual([a.id, b.id]);
    expect(bossNodeName({ bossId: a.id }, 1, never, kind)).toBe(tx(a.name));
    expect(bossNodeName({ bossId: a.id, bossNext: b.id }, 1, never, kind)).toBe(`${tx(a.name)} · ${tx(b.name)}`);
    // 망루 없이: 본 적 있는 것만 이름, 하나도 모르면 「우두머리」 하나
    expect(bossNodeName({ bossId: a.id, bossNext: b.id }, 0, never, kind)).toBe(kind);
    expect(bossNodeName({ bossId: a.id, bossNext: b.id }, 0, (id) => id === b.id, kind)).toBe(`${kind} · ${tx(b.name)}`);
  });
});

describe('결과의 「깊이 n 열림」 풍선', () => {
  it('새 깊이의 이름과 한 줄을 보이고, 자세한 것은 더 보기에 둔다', () => {
    const depths = Mutators.all().filter((m) => m.kind === 'depth');
    expect(depths.length).toBeGreaterThan(0);
    for (const d of depths) {
      const tip = depthOpenedTip(d.depth!);
      expect(tip.name).toBe(t('depart.depthName', { n: d.depth!, name: tx(d.name) }));
      expect(tip.desc).toBe(tx(d.desc));
      expect(tip.detail).toEqual((d.detail ?? []).map((l) => tx(l)));
    }
  });

  it('그 깊이의 변덕이 없으면 「깊이 n」 과 도장의 글', () => {
    expect(depthOpenedTip(999)).toEqual({ name: t('night.map.depth', { n: 999 }), desc: t('night.results.depth', { n: 999 }) });
  });
});
