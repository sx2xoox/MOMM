import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { GAME_ACTIONS, freshSave } from '@/meta';
import { setLang } from '@/i18n';
import { en } from '@/i18n/en';
import { hasEnglish, ko, t } from '@/i18n/ko';
import type { UiKey } from '@/i18n/ko';
import { CODEX_TABS, HUB_TABS } from '@/ui/state';

function leaves(node: unknown, prefix = ''): Array<[string, string]> {
  if (typeof node === 'string') return [[prefix, node]];
  if (!node || typeof node !== 'object') return [];
  return Object.entries(node).flatMap(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k));
}

const all = leaves(ko);
const has = (key: string): boolean => all.some(([k]) => k === key);

describe('화면 글 사전 (ko.ts)', () => {
  it('빈 줄이나 앞뒤 빈칸이 없다', () => {
    expect(all.length).toBeGreaterThan(100);
    for (const [k, s] of all) {
      expect(s.length, k).toBeGreaterThan(0);
      expect(s, k).toBe(s.trim());
      expect(s, k).not.toMatch(/ {2,}/);
    }
  });

  it('쓰지 않기로 한 말이 없다 (DESIGN 3장)', () => {
    const banned = [
      '영웅', '용사', '캐릭터', '무기', '웨폰', '스킬', '능력', '궁극기', '액티브', '아이템', '유물', '카드', '속성', '타입',
      '시너지', '세트', '경험치', 'EXP', '골드', '코인', '포인트', '젬', '랭크', '로비', '허브', '업그레이드', '특성',
      '스테이지', '챕터', '액트', '노드', '난이도', '승천', '뮤테이터', '모디파이어', '엘리트', '리더', '보스', '대시',
      '구르기', '부활', '리바이브', 'HP', '라이프', '쿨타임', '쿨다운', '버프', '디버프', '스택', '포션', '자석',
      'GAME OVER', 'VICTORY', '클리어', '멀티', '호스트', '클라이언트',
    ];
    for (const [k, s] of all) for (const word of banned) expect(s.includes(word), `${k}: "${s}" 에 "${word}"`).toBe(false);
  });

  it('광고 문구, 번역투, 멋부린 문장 부호가 없다 (DESIGN 4장)', () => {
    const banned = ['강력', '압도적', '궁극의', '전설의', '놀라운', '운명', '진정한', '당신', '에 의해', '를 통해', '을 통해', '되어진', '경험하세요', '지금 바로'];
    for (const [k, s] of all) {
      for (const word of banned) expect(s.includes(word), `${k}: "${s}" 에 "${word}"`).toBe(false);
      expect(s, k).not.toMatch(/[!！…—]|\.{3}/);
      expect(s, k).not.toMatch(/\p{Extended_Pictographic}/u);
    }
  });

  it('글은 해라체로 끝난다 (요·니다 로 끝나지 않는다)', () => {
    for (const [k, s] of all) expect(s, k).not.toMatch(/(니다|세요|어요|아요|해요|네요)[.?]?$/);
  });

  it('한 줄은 34자를 넘지 않는다', () => {
    for (const [k, s] of all) expect([...s].length, `${k}: "${s}"`).toBeLessThanOrEqual(34);
  });

  it('채워 넣는 자리는 {이름} 꼴이다', () => {
    for (const [k, s] of all) {
      const stripped = s.replace(/\{[a-z][A-Za-z0-9]*\}/g, '');
      expect(stripped, k).not.toMatch(/[{}]/);
    }
  });
});

describe('사전에 있어야 하는 것', () => {
  it('굴의 갈래와 도감의 갈래마다 이름과 한 줄이 있다', () => {
    for (const tab of HUB_TABS) {
      expect(has(`hub.tab.${tab}`), tab).toBe(true);
      expect(has(`hub.sub.${tab}`), tab).toBe(true);
    }
    for (const tab of CODEX_TABS) expect(has(`codex.tab.${tab}`), tab).toBe(true);
  });

  it('동작마다 이름이 있다', () => {
    for (const a of GAME_ACTIONS) expect(has(`action.${a}`), a).toBe(true);
  });

  it('켜고 끄는 설정과 미는 설정마다 이름이 있다', () => {
    const settings = freshSave(0).settings;
    for (const [k, v] of Object.entries(settings)) {
      // 처음 안내를 봤는지는 설정 화면에 나오지 않는다
      if (k === 'seenGuide' || k === 'keys' || k === 'lang' || k === 'nickname') continue;
      expect(typeof v === 'boolean' || typeof v === 'number', k).toBe(true);
      expect(has(`settings.${k}`), k).toBe(true);
    }
    expect(has('settings.nickname')).toBe(true);
    expect(has('settings.lang')).toBe(true);
  });
});

describe('t(): 글 찾기', () => {
  it('이름으로 글을 찾는다', () => {
    expect(t('hub.tab.depart')).toBe('출발');
    expect(t('title.tagline')).toBe('닭이 울기 전에.');
  });

  it('채워 넣는 자리를 채운다', () => {
    const [key, raw] = all.find(([, s]) => /\{[a-z]\w*\}/.test(s))!;
    const name = /\{([a-z]\w*)\}/.exec(raw)![1]!;
    const out = t(key as UiKey, { [name]: 7 });
    expect(out).toContain('7');
    expect(out).not.toContain(`{${name}}`);
  });

  it('없는 이름은 이름을 그대로 돌려준다 (빈 칸으로 사라지지 않는다)', () => {
    expect(t('no.such.key' as UiKey)).toBe('no.such.key');
  });

  it('영어 사전이 비어 있으면 영어를 골라도 한국어가 보인다', () => {
    if (Object.keys(en).length === 0) expect(hasEnglish()).toBe(false);
    setLang('en');
    try {
      for (const [k] of all.slice(0, 20)) expect(t(k as UiKey).length, k).toBeGreaterThan(0);
      if (!hasEnglish()) expect(t('hub.tab.home')).toBe('살림');
    } finally {
      setLang('ko');
    }
  });
});

describe('화면 코드', () => {
  function walk(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
      const p = path.join(dir, name);
      if (statSync(p).isDirectory()) walk(p, out);
      else if (/\.tsx?$/.test(name)) out.push(p);
    }
    return out;
  }
  const files = walk('src/ui');
  const code = (file: string): string =>
    readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ''))
      .replace(/\/\/[^\n]*/g, '');

  it('화면 글은 사전(ko.ts)을 거친다 — 코드에 한글을 바로 적지 않는다', () => {
    // dev: 개발용 견본 · fonts.ts: 글꼴이 올라왔는지 재 보는 견본 글자
    const skip = (f: string): boolean => f.includes(`${path.sep}dev${path.sep}`) || f.endsWith(`${path.sep}fonts.ts`);
    const found: string[] = [];
    for (const f of files) {
      if (skip(f)) continue;
      code(f)
        .split('\n')
        .forEach((line, i) => {
          if (/[가-힣]/.test(line)) found.push(`${f}:${i + 1}  ${line.trim()}`);
        });
    }
    expect(found).toEqual([]);
  });

  it('브라우저의 알림창과 저장소를 바로 부르지 않는다 (막힌 틀 안에서도 뜬다)', () => {
    const found: string[] = [];
    for (const f of [...files, 'src/main.ts']) {
      const text = code(f);
      if (/\b(alert|confirm|prompt)\s*\(/.test(text.replace(/askConfirm\s*\(/g, ''))) found.push(`${f}: alert/confirm/prompt`);
      if (/\b(localStorage|sessionStorage)\b/.test(text)) found.push(`${f}: storage`);
    }
    expect(found).toEqual([]);
  });

  it('스타일에 그라데이션·유리 효과·둥근 알약 모서리가 없다', () => {
    for (const name of readdirSync('src/styles')) {
      const css = readFileSync(path.join('src/styles', name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      expect(css, name).not.toMatch(/backdrop-filter/);
      expect(css, name).not.toMatch(/(radial|conic)-gradient/);
      // linear-gradient(c, c) 는 한 가지 색을 덧칠하는 용도로만 쓴다
      for (const m of css.matchAll(/linear-gradient\(((?:[^()]|\([^()]*\))*)\)/g)) {
        const parts = m[1]!.split(/,(?![^(]*\))/).map((s) => s.trim());
        expect(parts.length === 2 && parts[0] === parts[1], `${name}: ${m[0]}`).toBe(true);
      }
      for (const m of css.matchAll(/border-radius:\s*([^;]+);/g)) {
        expect(m[1]!.trim(), `${name}: ${m[0]}`).toMatch(/^(0|50%|var\(--radius\)|[012]px)$/);
      }
    }
  });
});
