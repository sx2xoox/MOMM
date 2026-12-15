/**
 * 도안 등록소: 이름이 빠지지 않았는지, 목록이 가지런한지, 어떤 이름·변주·크기를 줘도 그리다 넘어지지 않는지.
 * 그림이 좋은지는 여기서 따지지 않는다(도안표 tools/icon-sheet 에서 눈으로 본다).
 */
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { FALLBACK_MOTIF, MOTIFS, MOTIF_ALIASES, icons, motifInfo } from '@/render/icons';
import type { IconG } from '@/render/icons';
import { P } from '@/render/palette';

const WEAPONS = [
  'saechong', 'hwal', 'ttakchong', 'hwaseung', 'buchae', 'bangul', 'yeopjeon', 'solip', 'dokkaebibul', 'buk', 'meokmul', 'godeureum',
  'banditbul', 'horibyeong', 'dambaetdae', 'busitdol', 'tteokme', 'nat', 'geomungo', 'dadeumi', 'malttuk', 'kkwaenggwari', 'yeouguseul', 'deungjan',
];
const GUESTS = ['jokjebi', 'yeou', 'bueongi', 'sak', 'dokkaebi', 'neoguri', 'dukkeobi', 'horangi'];
const GAMES = [
  'jwibul', 'jegi', 'paengi', 'yut', 'yeon', 'neolttwigi', 'tuho', 'ttakji', 'gonggi', 'ganggangsullae', 'geune', 'juldarigi',
  'biseokchigi', 'sumbakkokjil', 'jachigi', 'gonu', 'sseolmae', 'gulleongsoe', 'talchum', 'bulkkot', 'chajeon', 'gossaum', 'ssireum', 'malttukbakgi',
];
const CHICKEN = ['comb', 'egg', 'crackedegg', 'feather', 'footprint', 'drumstick', 'nest', 'coop', 'beak', 'wishbone', 'rooster'];
const THINGS = [
  'persimmon', 'sandal', 'fist', 'eye', 'potlid', 'incense', 'taffy', 'key', 'lock', 'scroll', 'brush', 'seal', 'lantern', 'bell', 'janggu',
  'mountain', 'wave', 'cloud', 'star', 'sunegg', 'gate', 'bridge', 'well', 'trail', 'crossedtools',
];
const MARKS = ['reroll', 'banish', 'question'];
/** 기운마다 주제가 여럿 있어야 한다 */
const SUITS = ['fire', 'frost', 'shock', 'poison', 'shadow', 'moon', 'wind', 'luck'];

// ── 캔버스 없이 그려 보기 위한 가짜 ───────────────────────────────
class FakePath {
  constructor(_from?: unknown) {}
  moveTo(): void {}
  lineTo(): void {}
  arc(): void {}
  arcTo(): void {}
  ellipse(): void {}
  rect(): void {}
  roundRect(): void {}
  bezierCurveTo(): void {}
  quadraticCurveTo(): void {}
  closePath(): void {}
  addPath(): void {}
}

interface FakeG {
  g: IconG;
  depth: () => number;
  calls: () => number;
  /** 쓴 색(fillStyle·strokeStyle 에 넣은 값)들 */
  fills: () => string[];
}

function fakeG(): FakeG {
  let depth = 0;
  let calls = 0;
  const fills: string[] = [];
  const store: Record<string, unknown> = {};
  const g = new Proxy(store, {
    get(target, key: string) {
      if (key in target) return target[key];
      if (key === 'save') return () => void depth++;
      if (key === 'restore') return () => void depth--;
      if (key === 'measureText') return () => ({ width: 0 });
      return () => void calls++;
    },
    set(target, key: string, value) {
      if ((key === 'fillStyle' || key === 'strokeStyle') && typeof value === 'string') fills.push(value);
      target[key] = value;
      return true;
    },
  }) as unknown as IconG;
  return { g, depth: () => depth, calls: () => calls, fills: () => fills };
}

beforeAll(() => {
  (globalThis as { Path2D?: unknown }).Path2D ??= FakePath;
});

describe('도안 목록', () => {
  it('110개를 넘고, 이름순이며, 겹치지 않는다', () => {
    expect(MOTIFS.length).toBeGreaterThanOrEqual(110);
    expect([...MOTIFS].sort()).toEqual([...MOTIFS]);
    expect(new Set(MOTIFS).size).toBe(MOTIFS.length);
    expect(icons.motifs()).toEqual([...MOTIFS]);
  });

  it('이름은 소문자 로마자와 숫자뿐이다', () => {
    for (const name of MOTIFS) expect(name).toMatch(/^[a-z][a-z0-9]*$/);
    for (const [alias] of MOTIF_ALIASES) expect(alias).toMatch(/^[a-z][a-z0-9]*$/);
  });

  it('연장 24개, 밤손님 8명, 놀이 24가지가 다 있다', () => {
    for (const name of [...WEAPONS, ...GUESTS, ...GAMES]) expect(MOTIFS, name).toContain(name);
    expect(new Set(WEAPONS).size).toBe(24);
    expect(new Set(GAMES).size).toBe(24);
  });

  it('닭의 것, 몸과 살림, 표식이 다 있다', () => {
    for (const name of [...CHICKEN, ...THINGS, ...MARKS]) expect(MOTIFS, name).toContain(name);
  });

  it('기운마다 주제가 다섯 넘게 있다', () => {
    for (const suit of SUITS) {
      const n = MOTIFS.filter((name) => motifInfo(name)?.group === suit).length;
      expect(n, suit).toBeGreaterThanOrEqual(5);
    }
  });

  it('도안마다 설명과 변주 이름이 있다', () => {
    for (const name of MOTIFS) {
      const m = motifInfo(name);
      expect(m, name).toBeDefined();
      if (!m) continue;
      expect(m.ko.length, name).toBeGreaterThan(0);
      expect(m.n, name).toBeGreaterThanOrEqual(1);
      expect(m.n, name).toBeLessThanOrEqual(5);
      expect(m.vs.length, name).toBe(m.n);
      if (m.n > 1) for (const label of m.vs) expect(label.length, name).toBeGreaterThan(0);
    }
  });

  it('도안 열에 아홉은 변주가 둘 넘는다', () => {
    const many = MOTIFS.filter((name) => (motifInfo(name)?.n ?? 1) >= 2).length;
    expect(many / MOTIFS.length).toBeGreaterThan(0.9);
  });
});

describe('문서', () => {
  it('docs/plan/motifs.md 의 표가 등록소와 같다', () => {
    const doc = readFileSync('docs/plan/motifs.md', 'utf8');
    const rows = [...doc.matchAll(/^\| `([a-z0-9]+)` \| ([^|]+) \| ([^|]+) \|$/gm)];
    expect(rows.map((r) => r[1]).sort()).toEqual([...MOTIFS]);
    for (const [, name, ko, vs] of rows) {
      const m = motifInfo(name!);
      expect(ko!.trim(), name).toBe(m?.ko);
      expect(vs!.split(' · ').length, name).toBe(m?.n);
    }
  });

  it('그림 설명은 세 마디에서 여섯 마디다', () => {
    for (const name of MOTIFS) {
      const words = (motifInfo(name)?.ko ?? '').split(' ').length;
      expect(words, name).toBeGreaterThanOrEqual(3);
      expect(words, name).toBeLessThanOrEqual(6);
    }
  });
});

describe('이름 찾기', () => {
  it('has 는 본이름과 다른 이름을 알고, 없는 이름은 모른다', () => {
    expect(icons.has('torch')).toBe(true);
    expect(icons.has('jwibulnori')).toBe(true);
    expect(icons.has('no-such-motif')).toBe(false);
    expect(icons.has('')).toBe(false);
  });

  it('다른 이름은 본이름을 가리키고, 본이름과 겹치지 않는다', () => {
    const names = new Set(MOTIFS);
    for (const [alias, target] of MOTIF_ALIASES) {
      expect(names.has(alias), alias).toBe(false);
      expect(names.has(target), `${alias} → ${target}`).toBe(true);
      expect(motifInfo(alias)?.name).toBe(target);
    }
  });

  it('없는 이름을 대신할 도안이 등록되어 있다', () => {
    expect(MOTIFS).toContain(FALLBACK_MOTIF);
  });
});

describe('그리기', () => {
  it('모든 도안·변주·크기·색에서 넘어지지 않고, 캔버스 상태를 되돌려 놓는다', () => {
    for (const name of MOTIFS) {
      const n = motifInfo(name)?.n ?? 1;
      for (let v = 0; v < n; v++) {
        for (const size of [24, 48, 96]) {
          for (const tint of [undefined, P.jade]) {
            const f = fakeG();
            expect(() => icons.draw(f.g, { motif: name, variant: v, tint }, 40, 40, size), `${name} ${v} ${size}`).not.toThrow();
            expect(f.depth(), `${name} ${v} ${size}`).toBe(0);
            expect(f.calls(), `${name} ${v} ${size}`).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it('변주 번호는 접힌다: 넘치거나 음수여도 그린다', () => {
    for (const v of [-1, 7, 1000, 2.6, Number.NaN]) {
      const f = fakeG();
      expect(() => icons.draw(f.g, { motif: 'yut', variant: v }, 0, 0, 48)).not.toThrow();
      expect(f.calls()).toBeGreaterThan(0);
    }
  });

  it('tint 를 바꾸면 어느 도안의 어느 변주든 쓰는 색이 달라진다', () => {
    const deaf: string[] = [];
    for (const name of MOTIFS) {
      const n = motifInfo(name)?.n ?? 1;
      for (let v = 0; v < n; v++) {
        const a = fakeG();
        const b = fakeG();
        icons.draw(a.g, { motif: name, variant: v, tint: '#12ab34' }, 0, 0, 96);
        icons.draw(b.g, { motif: name, variant: v, tint: '#ab1234' }, 0, 0, 96);
        if (a.fills().join() === b.fills().join()) deaf.push(`${name} ${v}`);
      }
    }
    expect(deaf).toEqual([]);
  });

  it('없는 이름은 물음표 얼룩으로 그린다', () => {
    const a = fakeG();
    const b = fakeG();
    icons.draw(a.g, { motif: 'no-such-motif', variant: 3, tint: '#12ab34' }, 0, 0, 48);
    icons.draw(b.g, { motif: FALLBACK_MOTIF, variant: 0 }, 0, 0, 48);
    expect(a.calls()).toBeGreaterThan(0);
    expect(a.calls()).toBe(b.calls());
    expect(a.fills()).toEqual(b.fills());
  });

  it('크기가 0 이하면 아무것도 하지 않는다', () => {
    const f = fakeG();
    icons.draw(f.g, { motif: 'torch' }, 0, 0, 0);
    icons.draw(f.g, { motif: 'torch' }, 0, 0, -8);
    expect(f.calls()).toBe(0);
    expect(f.depth()).toBe(0);
  });
});

describe('밤손님의 연장 · 재주 그림에는 닭의 붉은빛이 없다', () => {
  // 더운 색 = 닭 (palette.ts · DESIGN.md 6장). 연장 · 재주는 밤손님의 것이라 이 색을 한 점도 쓰지 않는다
  const chicken = [P.cinnabar, P.vermilion, P.comb, P.persimmon, P.dawn, P.dawnHot, P.glaze, P.henRust].map((c) => c.toLowerCase());
  const gold = [P.gardenia, P.gardeniaLit].map((c) => c.toLowerCase());
  const used = (icon: Parameters<typeof icons.draw>[1]): string[] => {
    const out = new Set<string>();
    for (const size of [24, 48, 96]) {
      const f = fakeG();
      icons.draw(f.g, icon, 0, 0, size);
      for (const c of f.fills()) out.add(c.toLowerCase());
    }
    return [...out];
  };

  it('모든 재주 그림: 닭의 색이 없고, 금빛은 복(luck) 기운의 색으로 칠한 것만', async () => {
    await import('@/content');
    const { Skills } = await import('@/sim/registry');
    const { SUIT_COLOR } = await import('@/render/palette');
    const all = Skills.all();
    expect(all.length).toBeGreaterThan(20);
    for (const def of all) {
      const cs = used(def.icon);
      expect(cs.length, def.id).toBeGreaterThan(2);
      expect(cs.filter((c) => chicken.includes(c)), def.id).toEqual([]);
      if (def.icon.tint?.toLowerCase() !== SUIT_COLOR.luck.toLowerCase()) expect(cs.filter((c) => gold.includes(c)), def.id).toEqual([]);
    }
  });

  it('모든 연장 그림: 닭의 색이 없다 (끈 · 감개는 쪽빛)', async () => {
    await import('@/content');
    const { Weapons } = await import('@/sim/registry');
    const all = Weapons.all();
    expect(all.length).toBe(WEAPONS.length);
    for (const def of all) {
      const cs = used(def.icon);
      expect(cs.length, def.id).toBeGreaterThan(2);
      expect(cs.filter((c) => chicken.includes(c)), def.id).toEqual([]);
    }
  });

  it('놀이 · 연장 도안은 어느 변주든 닭의 색이 없다 (재주 · 연장이 다른 변주를 골라도)', () => {
    for (const name of [...GAMES, ...WEAPONS]) {
      const n = motifInfo(name)?.n ?? 1;
      for (let v = 0; v < n; v++) expect(used({ motif: name, variant: v }).filter((c) => chicken.includes(c)), `${name} ${v}`).toEqual([]);
    }
  });
});

describe('치자(금빛)는 주울 것의 색: 연장 그림에는 없다', () => {
  const rgb = (c: string): [number, number, number] | null => {
    const s = c.trim().toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(s)) {
      const n = parseInt(s.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    const m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/.exec(s);
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
  };
  /**
   * 금빛으로 읽히는 색: 치자 · 밝은 치자 · 치자를 밝힌 색의 언저리(누런 빛깔에 진하고 밝다).
   * 황토 · 놋쇠는 어둡고, 소색 · 닭의 크림은 옅어서 걸리지 않는다
   */
  const goldish = (c: string): boolean => {
    const v = rgb(c);
    if (v === null) return false;
    const [r, g, b] = v;
    const hi = Math.max(r, g, b);
    const lo = Math.min(r, g, b);
    if (hi !== r || hi === lo) return false;
    const hue = (60 * (g - b)) / (hi - lo);
    return hue >= 38 && hue <= 54 && (hi - lo) / hi >= 0.4 && hi / 255 >= 0.85;
  };
  const used = (icon: Parameters<typeof icons.draw>[1]): string[] => {
    const out = new Set<string>();
    for (const size of [24, 48, 96]) {
      const f = fakeG();
      icons.draw(f.g, icon, 0, 0, size);
      for (const c of f.fills()) out.add(c.toLowerCase());
    }
    return [...out];
  };

  it('연장 도안은 어느 변주든 치자도, 치자에 가까운 색도 쓰지 않는다 (놋쇠 · 엽전은 황토 쪽)', () => {
    for (const name of WEAPONS) {
      const n = motifInfo(name)?.n ?? 1;
      for (let v = 0; v < n; v++) {
        const cs = used({ motif: name, variant: v });
        expect(cs.length, `${name} ${v}`).toBeGreaterThan(2);
        expect(cs.filter(goldish), `${name} ${v}`).toEqual([]);
      }
    }
  });

  it('모든 연장 그림(등록된 연장의 icon 그대로)에도 금빛이 없다', async () => {
    await import('@/content');
    const { Weapons } = await import('@/sim/registry');
    for (const def of Weapons.all()) expect(used(def.icon).filter(goldish), def.id).toEqual([]);
  });

  it('가려내는 눈이 맞다: 치자 · 밝은 치자 · 밝힌 치자는 걸리고, 황토 · 소색 · 쪽빛은 안 걸린다', () => {
    expect([P.gardenia, P.gardeniaLit, '#f3ce74'].every(goldish)).toBe(true);
    expect([P.ochre, P.paper, P.paperAged, P.henCream, P.indigoLit, P.ash].some(goldish)).toBe(false);
    expect(used({ motif: 'yeopjeon', variant: 0, tint: P.gardenia }).some(goldish)).toBe(true);
  });
});

describe('밤손님의 재주 그림에는 닭의 붉은빛 · 주울 것의 금빛이 없다', () => {
  it('고싸움(맞붙은 고)과 팽이치기(팽이 가운데)는 찬 색으로 그린다', async () => {
    await import('@/content');
    const { Skills } = await import('@/sim/registry');
    const warm = [P.cinnabar, P.vermilion, P.comb, P.persimmon, P.gardenia, P.gardeniaLit, P.dawn].map((c) => c.toLowerCase());
    for (const id of ['gossaum', 'paengichigi']) {
      const def = Skills.get(id);
      for (const size of [24, 48, 96]) {
        const f = fakeG();
        icons.draw(f.g, def.icon, 0, 0, size);
        expect(f.fills().length, id).toBeGreaterThan(4);
        expect(f.fills().filter((c) => warm.includes(c.toLowerCase())), `${id} ${size}`).toEqual([]);
      }
    }
  });
});
