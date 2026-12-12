/**
 * 개발용 길잡이. 개발 서버에서만 불린다(빌드에는 들어가지 않는다).
 * 주소로 화면을 곧장 연다 — 화면을 찍어 보고 고칠 때 쓴다.
 *
 *  ?fill=1           진짜 콘텐츠 위에 견본을 채운다: 패 40장, 밤손님 8자리 … (dev/fixtures.ts)
 *  ?fixtures=n       견본을 갈래마다 n 개로 맞춘다 (1 = 하나씩만, 100 = 넘칠 만큼)
 *  ?save=veteran     오래 논 저장으로 시작한다 · ?save=fresh 빈 저장 · ?save=volatile 저장소가 막힌 곳
 *  ?screen=title|hub ?tab=depart|home|codex|feats|settings|lobby  ?sub=<도감·설정의 갈래>
 *  ?pick=<id>        도감에서 고를 것
 *  ?run=1            이어하기가 보이도록 저장된 판을 하나 둔다
 *
 * ?fill, ?fixtures, ?save 가 있으면 굴은 기억 속 선반에만 쓴다(dev/sandbox.ts) — 진짜 저장은 건드리지 않는다.
 */
import { screen } from '@/game/bridge';
import type { Screen } from '@/game/bridge';
import { accountXpAt, freshSave, masteryXpAt } from '@/meta';
import type { SaveData } from '@/meta';
import { Bosses, Cards, Characters, Enemies, MetaUpgrades, Mutators, Sets, Skills, Stories, Weapons } from '@/sim/registry';
import { hash01 } from '@/core/math';
import { hashString } from '@/core/rng';
import { P } from '@/render/palette';
import type { IconG } from '@/render/icons/api';
import type { IconSpec } from '@/render/look';
import { icons, provideIcons } from '../icons';
import { meta } from '../meta';
import { CODEX_TABS, codexPick, codexTab, hubTab, settingsGroup } from '../state';
import type { CodexTab, HubTab, SettingsGroup } from '../state';
import { shelve, useShelf } from './sandbox';

const q = (): URLSearchParams => new URLSearchParams(location.search);

/**
 * 견본의 도안 이름 가운데 진짜 도안에 없는 것을 그리는 붓 동그라미.
 * (진짜 콘텐츠의 빠진 그림은 도안 쪽이 물음표 얼룩으로 그린다 — 그것과 헷갈리지 않게 따로 둔다)
 */
function brushCircle(g: IconG, spec: IconSpec, cx: number, cy: number, size: number): void {
  const seed = hashString(spec.motif) + (spec.variant ?? 0) * 31;
  const r = size * 0.3;
  const start = hash01(seed) * Math.PI * 2;
  const sweep = Math.PI * (1.55 + hash01(seed + 1) * 0.3);
  const steps = 28;
  g.save();
  g.lineCap = 'round';
  g.strokeStyle = P.ink;
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps;
    const t1 = (i + 1.15) / steps;
    const press = Math.sin(Math.PI * Math.min(1, t0 * 1.15)) ** 0.6;
    g.lineWidth = Math.max(1, size * (0.035 + 0.075 * press));
    const wob = 1 + (hash01(seed + 7 + i) - 0.5) * 0.05;
    g.beginPath();
    g.arc(cx, cy, r * wob, start + sweep * t0, start + sweep * t1);
    g.stroke();
  }
  g.fillStyle = spec.tint ?? P.inkSoft;
  g.beginPath();
  g.arc(cx, cy, size * 0.075, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** 예순 판쯤 논 저장. 지금 등록된 콘텐츠를 보고 만든다 */
function veteranSave(): SaveData {
  const s = freshSave(Date.now());
  const chars = Characters.all();
  const first = chars[0]?.id ?? '';

  s.account = { xp: accountXpAt(23) + 420, level: 23 };
  s.feathers = 1720;
  s.eggs = 5;

  const c = s.counters;
  Object.assign(c, { runs: 64, wins: 9, dawns: 55, kills: 18422, usurps: 311, crowCuts: 140, bossKills: 37, 'max:depthWon': 3, 'max:act': 5 });
  Enemies.all().forEach((e, i) => {
    if (i % 7 !== 6) c[`kill:${e.id}`] = Math.round(4000 / (i + 1));
  });
  Bosses.all().forEach((b, i) => {
    if (b.act !== 0 && i % 5 !== 4) c[`boss:${b.id}`] = Math.max(1, 12 - i * 2);
  });
  chars.slice(0, 5).forEach((ch, i) => {
    c[`char:${ch.id}`] = 20 - i * 3;
    c[`win:${ch.id}`] = Math.max(0, 4 - i);
    const level = Math.max(1, 7 - i * 2);
    s.mastery[ch.id] = { xp: masteryXpAt(level) + 30, level, runs: 20 - i * 3, wins: Math.max(0, 4 - i), bestDepth: 2 - i };
  });
  Weapons.all().slice(0, 6).forEach((w, i) => {
    c[`weapon:${w.id}`] = 3 - (i % 3);
  });
  Sets.all().slice(0, 4).forEach((set, i) => {
    c[`set:${set.id}`] = 9 - i * 2;
  });

  const see = (ids: string[], skipEvery: number): void => {
    ids.forEach((id, i) => {
      if (i % skipEvery !== skipEvery - 1) s.codex.seen[id] = true;
    });
  };
  see(Weapons.ids(), 5);
  see(Skills.ids(), 4);
  see(Cards.ids(), 4);
  see(Sets.ids(), 3);
  see(Enemies.ids(), 7);
  see(Bosses.ids(), 5);
  Stories.all().forEach((st, i) => {
    if (i % 3 !== 2) s.story[st.id] = true;
  });

  MetaUpgrades.all().forEach((u, i) => {
    if (u.requires || i % 3 === 2) return;
    s.upgrades[u.id] = Math.max(1, u.maxRank - (i % 4));
  });

  const whims = Mutators.all().filter((m) => m.kind === 'whim');
  s.last = { charId: first, weaponId: null, depth: 2, whims: whims.slice(0, 2).map((w) => w.id) };
  return s;
}

/** 콘텐츠를 읽은 뒤, 굴을 불러오기 전에 */
export async function devBefore(): Promise<void> {
  const p = q();
  const sample = p.has('fill') || p.has('fixtures');
  if (sample || p.has('save')) useShelf(p.get('save') === 'volatile');
  if (sample) {
    const { registerFixtures } = await import('./fixtures');
    registerFixtures(Number(p.get('fixtures')) || 0);
    // 견본의 도안 이름 가운데 없는 것은 붓 동그라미로 그린다(물음표 얼룩은 진짜 콘텐츠의 빠진 그림에만)
    const real = icons.value;
    provideIcons({
      motifs: () => real.motifs(),
      has: (motif) => real.has(motif),
      draw: (g, spec, cx, cy, size) => (real.has(spec.motif) ? real.draw(g, spec, cx, cy, size) : brushCircle(g, spec, cx, cy, size)),
    });
  }
  if (p.get('save') === 'veteran') shelve(veteranSave());
}

/** 굴을 불러오고 제목 화면으로 넘어간 뒤 */
export function devAfter(): void {
  const p = q();
  if (p.get('save') === 'veteran') {
    // 불러오면서 한꺼번에 생긴 새 소식은 둘만 남긴다(보통은 한 판에 한둘이다)
    for (const id of meta.save.value.fresh.slice(2)) meta.clearFresh(id);
  }
  if (p.has('run')) meta.saveRun({ v: 1, config: {}, state: {}, savedAt: 1 });
  const s = p.get('screen');
  if (s) screen.value = s as Screen;
  const tab = p.get('tab');
  if (tab) hubTab.value = tab as HubTab;
  const sub = p.get('sub');
  if (sub) {
    if ((CODEX_TABS as readonly string[]).includes(sub)) codexTab.value = sub as CodexTab;
    else settingsGroup.value = sub as SettingsGroup;
  }
  const pick = p.get('pick');
  if (pick) codexPick.value = pick;
}
