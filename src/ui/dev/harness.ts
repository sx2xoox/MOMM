/**
 * 개발용 길잡이. 개발 서버에서만 불린다(빌드에는 들어가지 않는다).
 * 주소로 화면을 곧장 연다 — 화면을 찍어 보고 고칠 때 쓴다.
 *
 *  ?fixtures[=n]     견본 콘텐츠를 등록한다 (dev/fixtures.ts)
 *  ?save=veteran     오래 논 저장으로 시작한다
 *  ?screen=title|hub ?tab=depart|home|codex|feats|settings|lobby  ?sub=guests|tools|…
 *  ?pick=<id>        도감에서 고를 것
 *  ?run=1            이어하기가 보이도록 저장된 판을 하나 둔다
 */
import { screen } from '@/game/bridge';
import type { Screen } from '@/game/bridge';
import { Bosses, Cards, Characters, Enemies, MetaUpgrades, Sets, Skills, Weapons } from '@/sim/registry';
import type { RunResult } from '@/sim/types';
import { meta } from '../meta';
import { codexPick, codexTab, hubTab } from '../state';
import type { CodexTab, HubTab } from '../state';

const q = (): URLSearchParams => new URLSearchParams(location.search);

function seedVeteran(): void {
  const chars = Characters.all();
  const counters: Record<string, number> = {
    runs: 64,
    wins: 9,
    dawns: 55,
    kills: 18422,
    usurps: 311,
    crowCuts: 140,
    bossKills: 37,
    'max:depthWon': 3,
    'max:act': 5,
  };
  Enemies.all().forEach((e, i) => {
    if (i % 7 !== 6) counters[`kill:${e.id}`] = Math.round(4000 / (i + 1));
  });
  Bosses.all().forEach((b, i) => {
    if (b.act !== 0 && i % 5 !== 4) counters[`boss:${b.id}`] = Math.max(1, 12 - i * 2);
  });
  chars.slice(0, 5).forEach((c, i) => {
    counters[`char:${c.id}`] = 20 - i * 3;
    counters[`win:${c.id}`] = Math.max(0, 4 - i);
  });
  Weapons.all().slice(0, 6).forEach((w, i) => {
    counters[`weapon:${w.id}`] = 3 - (i % 3);
  });
  Sets.all().slice(0, 4).forEach((s, i) => {
    counters[`set:${s.id}`] = 9 - i * 2;
  });

  const result = (charId: string, won: boolean, extra: Partial<RunResult>): RunResult => ({
    won,
    act: won ? 5 : 3,
    depth: 0,
    time: 1500,
    kills: 300,
    bossKills: [],
    killedBy: null,
    level: 20,
    feathers: 0,
    eggs: 0,
    accountXp: 0,
    counters: {},
    build: { charId, weapon: { defId: '', level: 1, awakened: false, cd: 0, charge: 0, shots: 0 }, skills: [], cards: [], sets: [] },
    ...extra,
  });
  const first = chars[0]?.id ?? 'jokjebi';
  meta.applyRunResult(result(first, true, { feathers: 1720, eggs: 5, accountXp: 46000, counters }));
  // 숙련이 보이도록 같은 밤손님으로 몇 판 더
  for (let i = 0; i < 9; i++) meta.applyRunResult(result(first, i % 3 === 0, {}));
  for (const c of chars.slice(1, 4)) meta.applyRunResult(result(c.id, false, {}));

  const seen: string[] = [];
  const mark = (ids: string[], skipEvery: number): void => {
    ids.forEach((id, i) => {
      if (i % skipEvery !== skipEvery - 1) seen.push(id);
    });
  };
  mark(Weapons.ids(), 5);
  mark(Skills.ids(), 4);
  mark(Cards.ids(), 4);
  mark(Sets.ids(), 3);
  mark(Enemies.ids(), 7);
  mark(Bosses.ids(), 5);
  mark(Characters.ids(), 99);
  meta.markSeen(seen);

  // 살림 몇 가지를 들여 둔다
  const buy = ['m.hp', 'm.hp', 'm.hp', 'm.dmg', 'm.dmg', 'm.speed', 'm.regen', 'm.regen', 'm.regen', 'm.reroll'];
  for (const id of buy) if (MetaUpgrades.has(id)) meta.buyUpgrade(id);
}

/** 콘텐츠를 읽은 뒤, 화면을 띄우기 전에 */
export async function devBefore(): Promise<void> {
  const p = q();
  if (p.has('fixtures')) {
    const { registerFixtures } = await import('./fixtures');
    registerFixtures(Number(p.get('fixtures')) || 0);
  }
  if (p.get('save') === 'veteran') seedVeteran();
  if (p.has('run')) meta.saveRun({ v: 1, config: {}, state: {}, savedAt: 1 });
}

/** 제목 화면으로 넘어간 뒤 */
export function devAfter(): void {
  const p = q();
  const s = p.get('screen');
  if (s) screen.value = s as Screen;
  const tab = p.get('tab');
  if (tab) hubTab.value = tab as HubTab;
  const sub = p.get('sub');
  if (sub) codexTab.value = sub as CodexTab;
  const pick = p.get('pick');
  if (pick) codexPick.value = pick;
}
