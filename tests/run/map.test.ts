/**
 * 지도의 약속. 씨앗 500개 × 경 다섯으로 본다:
 * 모양(열·행·길), 길이 엇갈리지 않음, 어디든 닿고 어디서든 나아감, 길목 종류의 수와 자리, 목표의 섞임.
 */
import { describe, expect, it } from 'vitest';
import { Rng } from '@/core/rng';
import { generateMap, MAP_COLS, MAP_ROWS, nextNodes } from '@/sim/run';
import type { MapRules } from '@/sim/run';
import type { MapNode, RunMap } from '@/sim/types';

const SEEDS = 500;
const rules = (act: number, over: Partial<MapRules> = {}): MapRules => ({ act, events: 5, hunts: true, bosses: ['boss'], ...over });
const make = (seed: number, r: MapRules): RunMap => generateMap(new Rng(`map-test/${seed}/${r.act}`), r);
const breather = (n: MapNode): boolean => n.kind === 'shop' || n.kind === 'rest';
const count = (m: RunMap, test: (n: MapNode) => boolean): number => m.nodes.filter(test).length;

function eachMap(fn: (m: RunMap, r: MapRules, label: string) => void, over: Partial<MapRules> = {}): void {
  for (let seed = 0; seed < SEEDS; seed++) {
    for (let act = 1; act <= 5; act++) {
      const r = rules(act, over);
      fn(make(seed, r), r, `씨앗 ${seed} · ${act}경`);
    }
  }
}

describe('지도의 모양', () => {
  it('일곱 열, 열마다 길목 둘이나 셋, 행은 겹치지 않는다', () => {
    eachMap((m, _r, label) => {
      expect(m.at, label).toBe(-1);
      m.nodes.forEach((n, i) => expect(n.id, label).toBe(i));
      for (let c = 0; c < MAP_COLS; c++) {
        const col = m.nodes.filter((n) => n.col === c);
        expect(col.length, `${label} ${c}열`).toBeGreaterThanOrEqual(2);
        expect(col.length, `${label} ${c}열`).toBeLessThanOrEqual(3);
        const rows = col.map((n) => n.row);
        expect(new Set(rows).size, `${label} ${c}열 행`).toBe(rows.length);
        for (const row of rows) expect(row >= 0 && row < MAP_ROWS, label).toBe(true);
      }
      for (const n of m.nodes) expect(n.visited, label).toBe(false);
    });
  });

  it('길목은 다음 열의 하나나 둘로 이어지고, 길은 엇갈리지 않는다', () => {
    eachMap((m, _r, label) => {
      for (const n of m.nodes) {
        if (n.col >= MAP_COLS - 1) continue;
        expect(n.next.length, `${label} 길목 ${n.id}`).toBeGreaterThanOrEqual(1);
        expect(n.next.length, `${label} 길목 ${n.id}`).toBeLessThanOrEqual(2);
        expect(new Set(n.next).size, label).toBe(n.next.length);
        for (const id of n.next) expect(m.nodes[id].col, label).toBe(n.col + 1);
      }
      // 같은 열에서 위에 있는 길목의 길은 아래 길목의 길보다 아래로 내려가지 않는다
      for (let c = 0; c + 1 < MAP_COLS; c++) {
        const col = m.nodes.filter((n) => n.col === c).sort((a, b) => a.row - b.row);
        for (let i = 0; i + 1 < col.length; i++) {
          const upper = Math.max(...col[i].next.map((id) => m.nodes[id].row));
          const lower = Math.min(...col[i + 1].next.map((id) => m.nodes[id].row));
          expect(upper, `${label} ${c}열 엇갈림`).toBeLessThanOrEqual(lower);
        }
      }
    });
  });

  it('어느 길목이든 닿을 수 있고, 어느 길목에서든 우두머리까지 갈 수 있다', () => {
    eachMap((m, _r, label) => {
      const reached = new Set<number>();
      const stack = nextNodes(m).map((n) => n.id);
      while (stack.length > 0) {
        const id = stack.pop()!;
        if (reached.has(id)) continue;
        reached.add(id);
        stack.push(...m.nodes[id].next);
      }
      expect(reached.size, `${label} 닿는 길목`).toBe(m.nodes.length);
      const boss = m.nodes[m.nodes.length - 1];
      expect(boss.kind, label).toBe('boss');
      const toBoss = (n: MapNode): boolean => n === boss || n.next.some((id) => toBoss(m.nodes[id]));
      for (const n of m.nodes) expect(toBoss(n), `${label} 길목 ${n.id} 에서 우두머리까지`).toBe(true);
    });
  });

  it('우두머리는 일곱 열 뒤에 차례로 서고, 마지막 열의 모든 길목이 첫 우두머리로 이어진다', () => {
    for (let seed = 0; seed < 60; seed++) {
      const m = make(seed, rules(5, { bosses: ['a', 'b', 'c'] }));
      const bosses = m.nodes.filter((n) => n.kind === 'boss');
      expect(bosses.map((n) => n.bossId)).toEqual(['a', 'b', 'c']);
      expect(bosses.map((n) => n.col)).toEqual([MAP_COLS, MAP_COLS + 1, MAP_COLS + 2]);
      for (const n of m.nodes.filter((x) => x.col === MAP_COLS - 1)) expect(n.next).toEqual([bosses[0].id]);
      expect(bosses[0].next).toEqual([bosses[1].id]);
      expect(bosses[1].next).toEqual([bosses[2].id]);
      expect(bosses[2].next).toEqual([]);
      for (const b of bosses) expect(b.objective).toBe('boss');

      const none = make(seed, rules(2, { bosses: [] }));
      expect(count(none, (n) => n.kind === 'boss')).toBe(0);
      for (const n of none.nodes.filter((x) => x.col === MAP_COLS - 1)) expect(n.next).toEqual([]);
    }
  });

  it('같은 씨앗이면 같은 지도, 다른 씨앗이면 다른 지도', () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 100; seed++) {
      const a = JSON.stringify(make(seed, rules(2)));
      expect(JSON.stringify(make(seed, rules(2)))).toBe(a);
      seen.add(a);
    }
    expect(seen.size).toBeGreaterThan(95);
  });
});

describe('길목의 종류', () => {
  it('첫 열은 언제나 싸움(섬멸)이다', () => {
    eachMap((m, _r, label) => {
      for (const n of m.nodes.filter((x) => x.col === 0)) {
        expect(n.kind, label).toBe('fight');
        expect(n.objective, label).toBe('purge');
      }
    });
  });

  it('쉼터·장터는 한 길 위에서 잇달아 나오지 않는다', () => {
    eachMap((m, _r, label) => {
      for (const n of m.nodes) {
        if (!breather(n)) continue;
        for (const id of n.next) expect(breather(m.nodes[id]), `${label} 길목 ${n.id} → ${id}`).toBe(false);
      }
    });
  });

  it('우두머리 앞 열은 전부 쉼터나 장터이고, 쉼터가 하나는 있다', () => {
    eachMap((m, _r, label) => {
      const tail = m.nodes.filter((n) => n.col === MAP_COLS - 1);
      for (const n of tail) expect(breather(n), `${label} 길목 ${n.id}`).toBe(true);
      expect(tail.some((n) => n.kind === 'rest'), label).toBe(true);
    });
  });

  it('사냥은 경마다 하나나 둘, 셋째 열부터. 사건 하나나 둘, 보따리는 없거나 하나', () => {
    const hunts = [0, 0, 0, 0];
    eachMap((m, _r, label) => {
      const h = m.nodes.filter((n) => n.kind === 'hunt');
      expect(h.length, `${label} 사냥`).toBeGreaterThanOrEqual(1);
      expect(h.length, `${label} 사냥`).toBeLessThanOrEqual(2);
      hunts[h.length]++;
      for (const n of h) {
        expect(n.col, `${label} 사냥 자리`).toBeGreaterThanOrEqual(2);
        expect(n.col, `${label} 사냥 자리`).toBeLessThan(MAP_COLS - 1);
        expect(n.objective, label).toBe('hunt');
      }
      const e = count(m, (n) => n.kind === 'event');
      expect(e, `${label} 사건`).toBeGreaterThanOrEqual(1);
      expect(e, `${label} 사건`).toBeLessThanOrEqual(2);
      expect(count(m, (n) => n.kind === 'chest'), `${label} 보따리`).toBeLessThanOrEqual(1);
    });
    // 하나짜리와 둘짜리가 둘 다 나온다
    expect(hunts[1]).toBeGreaterThan(SEEDS);
    expect(hunts[2]).toBeGreaterThan(SEEDS);
  });

  it('어느 열에서든 싸울 길이 하나는 남는다 (가운데 열의 조용한 길목은 하나까지)', () => {
    eachMap((m, _r, label) => {
      for (let c = 1; c < MAP_COLS - 1; c++) {
        const quiet = count(m, (n) => n.col === c && (breather(n) || n.kind === 'event' || n.kind === 'chest'));
        expect(quiet, `${label} ${c}열`).toBeLessThanOrEqual(1);
      }
    });
  });

  it('꺼낼 사건이 없으면 사건 길목이 없고, 하나뿐이면 하나만 둔다', () => {
    eachMap((m) => expect(count(m, (n) => n.kind === 'event')).toBe(0), { events: 0 });
    eachMap((m) => expect(count(m, (n) => n.kind === 'event')).toBe(1), { events: 1 });
  });

  it('사냥감이 없는 경에는 사냥 길목이 없다. 변덕이 켜지면 하나 더 선다', () => {
    eachMap((m) => expect(count(m, (n) => n.kind === 'hunt')).toBe(0), { hunts: false });
    let three = 0;
    eachMap((m, _r, label) => {
      const h = count(m, (n) => n.kind === 'hunt');
      expect(h, label).toBeGreaterThanOrEqual(2);
      expect(h, label).toBeLessThanOrEqual(3);
      if (h === 3) three++;
    }, { extraHunt: true });
    expect(three).toBeGreaterThan(0);
  });
});

describe('싸움의 목표', () => {
  it('싸움 길목에는 목표가 있고, 조용한 길목에는 없다', () => {
    eachMap((m, _r, label) => {
      for (const n of m.nodes) {
        if (n.kind === 'fight') expect(['purge', 'survive', 'silence'], `${label} 길목 ${n.id}`).toContain(n.objective);
        else if (n.kind !== 'hunt' && n.kind !== 'boss') expect(n.objective, `${label} 길목 ${n.id}`).toBeUndefined();
      }
    });
  });

  it('초경에는 울음 끊기가 꼭 하나, 버티기는 없거나 하나', () => {
    let withSurvive = 0;
    for (let seed = 0; seed < SEEDS; seed++) {
      const m = make(seed, rules(1));
      expect(count(m, (n) => n.objective === 'silence'), `씨앗 ${seed}`).toBe(1);
      const s = count(m, (n) => n.objective === 'survive');
      expect(s, `씨앗 ${seed}`).toBeLessThanOrEqual(1);
      withSurvive += s;
    }
    expect(withSurvive).toBeGreaterThan(SEEDS * 0.2);
    expect(withSurvive).toBeLessThan(SEEDS * 0.5);
  });

  it('이경부터는 버티기와 울음 끊기가 저마다 하나 이상', () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      for (let act = 2; act <= 7; act++) {
        const m = make(seed, rules(act));
        expect(count(m, (n) => n.objective === 'survive'), `씨앗 ${seed} · ${act}경 버티기`).toBeGreaterThanOrEqual(1);
        expect(count(m, (n) => n.objective === 'silence'), `씨앗 ${seed} · ${act}경 울음 끊기`).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('섬멸이 가장 흔하다', () => {
    const total = { purge: 0, survive: 0, silence: 0 };
    eachMap((m) => {
      for (const n of m.nodes) if (n.kind === 'fight') total[n.objective as keyof typeof total]++;
    });
    expect(total.purge).toBeGreaterThan(total.survive * 1.5);
    expect(total.purge).toBeGreaterThan(total.silence * 1.5);
  });
});

describe('nextNodes', () => {
  it('출발 전에는 첫 열 전부, 그 뒤로는 선 길목에서 이어진 것만', () => {
    const m = make(7, rules(1));
    expect(nextNodes(m).every((n) => n.col === 0)).toBe(true);
    expect(nextNodes(m).length).toBe(count(m, (n) => n.col === 0));
    m.at = nextNodes(m)[0].id;
    expect(nextNodes(m).map((n) => n.id)).toEqual(m.nodes[m.at].next);
    m.at = m.nodes.length - 1;
    expect(nextNodes(m)).toEqual([]);
  });
});
