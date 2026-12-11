/**
 * 이야기꾼의 화면 글 (docs/plan/story.md 5.1 · 5.2 · 5.3 · 5.5):
 *  - 사전의 글이 기획서의 「 」 안 글과 한 자도 다르지 않다 (기획서를 읽어 맞춰 본다).
 *  - 결과 화면의 한 줄: 조건 붙은 줄은 조건이 맞을 때만, 절반은 그 가운데서, 판의 씨앗에서 고르고, 앞 판의 줄은 뺀다.
 *  - 여는 화면의 한 줄: 켤 때마다 하나, 켠 동안은 그대로.
 *  - 길잡이: 여섯 줄이 제 이름으로 뜨고, 글쇠 그림은 기기에 맞춰 따로 붙는다.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { guideLine } from '@/game/guide';
import { GUIDE_IDS, type GuideId } from '@/game/state';
import { PAD_LABEL } from '@/input/pad';
import { freshSave } from '@/meta';
import { t } from '@/i18n/ko';
import type { UiKey } from '@/i18n/ko';
import { BOOT_LINES, BOOT_READ_MS, bootLine, bootLineAt, markInked, readLeft } from '@/ui/screens/bootLine';
import { conditionalLines, guideKeys, lineFor, lineRunId, pickLine } from '@/ui/screens/run/overlays/night/logic';
import type { LineFacts, LineMemory } from '@/ui/screens/run/overlays/night/logic';

// ── 기획서의 글 ──────────────────────────────────────────────────────────────

const plan = readFileSync('docs/plan/story.md', 'utf8');

/** "### 5.x" 절의 표에서 「 」 안 글을 줄마다 하나씩 (col: 「 」 가운데 몇 번째인가, -1 = 마지막) */
function planLines(head: string, col: 0 | -1 = 0): string[] {
  const at = plan.indexOf(head);
  expect(at, head).toBeGreaterThanOrEqual(0);
  const rest = plan.slice(at + head.length);
  const end = rest.search(/\n#{2,3} /);
  const body = end < 0 ? rest : rest.slice(0, end);
  const out: string[] = [];
  for (const row of body.split('\n')) {
    if (!row.startsWith('|')) continue;
    const quotes = [...row.matchAll(/「([^」]*)」/g)].map((m) => m[1]!);
    if (quotes.length === 0) continue;
    out.push(col === 0 ? quotes[0]! : quotes[quotes.length - 1]!);
  }
  return out;
}

const DAWN = planLines('### 5.1');
const WIN = planLines('### 5.2');
const BOOT = planLines('### 5.3');
const GUIDE = planLines('### 5.5', -1);
/** 5.5 표의 차례: 이동 · 겨누기와 쏘기 · 회피 · 서열 · 울음 · 패 */
const GUIDE_ORDER: readonly GuideId[] = ['move', 'shoot', 'dash', 'leader', 'crow', 'pick'];

const cp = (s: string): number => [...s].length;

describe('사전의 글은 기획서 5장의 글 그대로다', () => {
  it('기획서에서 열두 · 여섯 · 열 · 여섯 줄을 읽는다', () => {
    expect(DAWN).toHaveLength(12);
    expect(WIN).toHaveLength(6);
    expect(BOOT).toHaveLength(10);
    expect(GUIDE).toHaveLength(6);
  });

  it('「날이 밝았다.」 밑의 열두 줄', () => {
    DAWN.forEach((line, i) => expect(t(`night.results.dawn.d${i + 1}` as UiKey)).toBe(line));
  });

  it('「밤을 지켰다.」 밑의 여섯 줄', () => {
    WIN.forEach((line, i) => expect(t(`night.results.win.w${i + 1}` as UiKey)).toBe(line));
  });

  it('여는 화면의 열 줄 (24자 안)', () => {
    expect(BOOT_LINES).toHaveLength(BOOT.length);
    BOOT.forEach((line, i) => {
      expect(t(`boot.lines.${BOOT_LINES[i]!}`)).toBe(line);
      expect(cp(line)).toBeLessThanOrEqual(24);
    });
  });

  it('길잡이 여섯 줄 (글쇠 이름이 없다)', () => {
    expect([...GUIDE_ORDER].sort()).toEqual([...GUIDE_IDS].sort());
    GUIDE.forEach((line, i) => {
      const id = GUIDE_ORDER[i]!;
      expect(guideLine(id)).toBe(line);
      expect(line).not.toMatch(/[A-Za-z{}]/);
    });
  });

  it('줄마다 34자 안, 마침표로 끝나고, 느낌표 · 말줄임표 · 줄표가 없다', () => {
    for (const line of [...DAWN, ...WIN, ...BOOT, ...GUIDE]) {
      expect(cp(line), line).toBeLessThanOrEqual(34);
      expect(line.endsWith('.'), line).toBe(true);
      expect(line, line).not.toMatch(/[!！…—]|\.{3}/);
    }
  });
});

// ── 결과 화면의 한 줄 ────────────────────────────────────────────────────────

const lost = (over: Partial<LineFacts['result']> = {}, extra: Partial<LineFacts> = {}): LineFacts => ({
  won: false,
  result: { act: 2, time: 600, kills: 200, killedBy: 'byeongari', level: 9, ...over },
  depth: 0,
  byBoss: false,
  seed: 'night-1',
  ...extra,
});
const won = (depth: number, seed = 'night-1'): LineFacts => ({ ...lost(), won: true, depth, seed });

describe('결과 화면의 한 줄', () => {
  it('조건 붙은 줄은 그 판이 조건에 맞을 때만 후보에 든다 (경계까지)', () => {
    expect(conditionalLines(lost({ act: 1, time: 149 }))).toContain('d9');
    expect(conditionalLines(lost({ act: 1, time: 150 }))).not.toContain('d9');
    expect(conditionalLines(lost({ act: 2, time: 60 }))).not.toContain('d9');
    expect(conditionalLines(lost({}, { byBoss: true }))).toContain('d10');
    expect(conditionalLines(lost({ act: 4 }))).not.toContain('d11');
    expect(conditionalLines(lost({ act: 5 }))).toContain('d11');
    expect(conditionalLines(lost({ act: 7 }))).toContain('d11');
    expect(conditionalLines(lost({ kills: 999 }))).not.toContain('d12');
    expect(conditionalLines(lost({ kills: 1000 }))).toContain('d12');
    expect(conditionalLines(lost())).toEqual([]);
    expect(conditionalLines(won(0))).toEqual([]);
    expect(conditionalLines(won(1))).toEqual(['w6']);
  });

  it('조건이 없는 판은 조건 없는 줄만 나오고, 여러 판이면 그 줄이 다 나온다', () => {
    const dawn = new Set<string>();
    const win = new Set<string>();
    for (let i = 0; i < 300; i++) {
      dawn.add(pickLine(lost({}, { seed: `s${i}` }), null));
      win.add(pickLine(won(0, `s${i}`), null));
    }
    expect([...dawn].sort()).toEqual(['d1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7', 'd8']);
    expect([...win].sort()).toEqual(['w1', 'w2', 'w3', 'w4', 'w5']);
  });

  it('조건에 맞는 줄이 있으면 절반쯤은 그 가운데서 고른다', () => {
    let special = 0;
    let n = 0;
    for (let i = 0; i < 600; i++) {
      const k = pickLine(lost({ act: 5, kills: 1200 }, { seed: `deep${i}`, byBoss: true }), null);
      n++;
      if (k === 'd10' || k === 'd11' || k === 'd12') special++;
      expect(k).not.toBe('d9');
    }
    expect(special / n).toBeGreaterThan(0.4);
    expect(special / n).toBeLessThan(0.6);
    let deep = 0;
    for (let i = 0; i < 600; i++) if (pickLine(won(3, `w${i}`), null) === 'w6') deep++;
    expect(deep / 600).toBeGreaterThan(0.4);
    expect(deep / 600).toBeLessThan(0.6);
  });

  it('난수는 판의 씨앗에서 뽑는다: 같은 판이면 같은 줄, 씨앗이 다르면 줄도 갈린다', () => {
    expect(pickLine(lost(), null)).toBe(pickLine(lost(), null));
    const bySeed = new Set<string>();
    for (let i = 0; i < 40; i++) bySeed.add(pickLine(lost({}, { seed: `run-${i}` }), null));
    expect(bySeed.size).toBeGreaterThan(3);
    expect(lineRunId(lost({}, { seed: 'a' }))).not.toBe(lineRunId(lost({}, { seed: 'b' })));
  });

  it('같은 결과를 다시 열면 같은 줄이고, 다음 판은 앞 판의 줄을 뺀다', () => {
    let memory: LineMemory | null = null;
    for (let i = 0; i < 120; i++) {
      const f = i % 3 === 0 ? won(i % 2, `r${i}`) : lost({ kills: i * 9 }, { seed: `r${i}` });
      const before: LineMemory | null = memory;
      const now: LineMemory = lineFor(f, before);
      if (before !== null) expect(now.key).not.toBe(before.key);
      // 같은 결과를 다시 연다 (덧판이 다시 그려지거나 다시 뜬다)
      expect(lineFor(f, now)).toEqual(now);
      expect(lineFor(f, now).key).toBe(now.key);
      memory = now;
    }
  });

  it('고른 줄은 진 판이면 새벽 줄, 지킨 판이면 지킨 밤 줄이다', () => {
    for (let i = 0; i < 50; i++) {
      expect(lineFor(lost({ act: 1 + (i % 6), time: 60 + i * 37 }, { seed: `x${i}`, byBoss: i % 2 === 0 }), null).key).toMatch(/^d\d+$/);
      expect(lineFor(won(i % 3, `x${i}`), null).key).toMatch(/^w\d$/);
    }
  });
});

// ── 여는 화면의 한 줄 ────────────────────────────────────────────────────────

describe('여는 화면의 한 줄', () => {
  it('켠 때마다 열 줄 가운데 하나를 고르고, 여러 번 켜면 열 줄이 다 나온다', () => {
    const seen = new Set<string>();
    const start = 1_765_400_000_000;
    for (let i = 0; i < 400; i++) seen.add(bootLineAt(start + i * 137));
    expect([...seen].sort()).toEqual([...BOOT_LINES].sort());
    expect(bootLineAt(start)).toBe(bootLineAt(start));
  });

  it('켠 동안은 줄을 바꾸지 않는다', () => {
    const a = bootLine();
    expect(BOOT_LINES).toContain(a);
    for (let i = 0; i < 5; i++) expect(bootLine()).toBe(a);
  });

  it('줄은 읽을 만큼 보인다: 읽는 일이 빨리 끝나면 남은 시간만큼 제목 위에 남는다', () => {
    // 줄이 그려지기 전에는 남길 것이 없다
    expect(readLeft(500)).toBe(0);
    markInked(1000);
    expect(readLeft(1080)).toBe(BOOT_READ_MS - 80);
    expect(readLeft(1000 + BOOT_READ_MS)).toBe(0);
    expect(readLeft(9000)).toBe(0);
    // 처음 그려진 때만 센다
    markInked(4000);
    expect(readLeft(1100)).toBe(BOOT_READ_MS - 100);
    expect(BOOT_READ_MS).toBeGreaterThanOrEqual(1000);
  });
});

// ── 길잡이의 글쇠 ────────────────────────────────────────────────────────────

describe('길잡이 옆의 글쇠 그림', () => {
  const settings = freshSave(0).settings;

  it('키보드: 배정된 키를 그대로 그린다', () => {
    const k = settings.keys;
    expect(guideKeys('move', 'keyboard', settings)).toEqual([k.up[0], k.left[0], k.down[0], k.right[0]]);
    expect(guideKeys('shoot', 'keyboard', { ...settings, autoAim: false, autoFire: false })).toEqual([k.fire[0]]);
    expect(guideKeys('dash', 'keyboard', settings)).toEqual([k.dash[0]]);
    expect(guideKeys('pick', 'keyboard', settings)).toEqual(['Digit1', 'Digit2', 'Digit3']);
    const moved = { ...settings, keys: { ...k, dash: ['ShiftLeft'] } };
    expect(guideKeys('dash', 'keyboard', moved)).toEqual(['ShiftLeft']);
  });

  it('패드: 단추와 막대 이름', () => {
    expect(guideKeys('move', 'gamepad', settings)).toEqual(['LS']);
    expect(guideKeys('shoot', 'gamepad', { ...settings, autoAim: false, autoFire: false })).toEqual(['RS', PAD_LABEL.fire]);
    expect(guideKeys('dash', 'gamepad', settings)).toEqual([PAD_LABEL.dash]);
    expect(guideKeys('pick', 'gamepad', settings)).toEqual([PAD_LABEL.ok]);
  });

  it('터치, 알아서 겨누고 쏘기, 대장닭 · 울음에는 글쇠가 없다', () => {
    for (const id of GUIDE_IDS) expect(guideKeys(id, 'touch', settings)).toEqual([]);
    expect(guideKeys('shoot', 'keyboard', { ...settings, autoAim: true, autoFire: true })).toEqual([]);
    for (const d of ['keyboard', 'gamepad'] as const) {
      expect(guideKeys('leader', d, settings)).toEqual([]);
      expect(guideKeys('crow', d, settings)).toEqual([]);
    }
  });
});
