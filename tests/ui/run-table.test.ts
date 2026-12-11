import { describe, expect, it } from 'vitest';
import '@/content';
import { tx } from '@/i18n';
import { t } from '@/i18n/ko';
import { MAX_LEVEL } from '@/sim/build';
import { Cards, Enemies, Events, Skills, Weapons } from '@/sim/registry';
import type { EventDef, Offer, ShopItem, UpgradeOption } from '@/sim/types';
import {
  blockLine,
  buyBlock,
  digitIndex,
  EVENT_DETAIL_LINES,
  eventChoiceDetail,
  eventChoices,
  endsInBatchim,
  leadsToFight,
  shownGains,
  restViews,
  rewardLine,
  signed,
  viewGain,
  viewOption,
} from '@/ui/screens/run/overlays/table/options';

type RestOffer = Extract<Offer, { kind: 'rest' }>;

const card = Cards.all()[0]!;
const skill = Skills.all().find((s) => (s.levels?.length ?? 0) >= 2) ?? Skills.all()[0]!;
const weapon = Weapons.all().find((w) => (w.levels?.length ?? 0) >= 2) ?? Weapons.all()[0]!;

describe('고를 것을 패의 꼴로 (viewOption)', () => {
  it('새 패는 붉은 바탕 "새", 이미 가진 패는 붉은 테 "n장"', () => {
    const fresh = viewOption({ kind: 'card', id: card.id, level: 1 });
    expect(fresh.card).toBe(card);
    expect(fresh.mark).toEqual({ label: t('seal.fresh'), cut: 'fill' });
    expect(fresh.banishable).toBe(true);
    const more = viewOption({ kind: 'card', id: card.id, level: 3 });
    expect(more.mark).toEqual({ label: t('table.mark.stacks', { n: 3 }), cut: 'line' });
  });

  it('새 재주는 치울 수 있고, 오르는 재주는 단계를 찍고 치울 수 없다', () => {
    const fresh = viewOption({ kind: 'skill', id: skill.id, level: 1 });
    expect(fresh.mark?.label).toBe(t('seal.fresh'));
    expect(fresh.banishable).toBe(true);
    expect(fresh.pips).toEqual({ value: 1, max: MAX_LEVEL });
    const up = viewOption({ kind: 'skillUp', id: skill.id, level: 2 });
    expect(up.mark).toEqual({ label: t('codex.level', { n: 2 }), cut: 'line' });
    expect(up.banishable).toBe(false);
    expect(up.pips).toEqual({ value: 2, max: MAX_LEVEL });
    if (skill.levels?.[0]) expect(up.line.length).toBeGreaterThan(0);
  });

  it('각성·비기는 치자빛으로 밝히고 칸을 다 채운다', () => {
    const aw = viewOption({ kind: 'awakenWeapon', id: weapon.id, level: MAX_LEVEL });
    expect(aw.bright).toBe(true);
    expect(aw.mark?.label).toBe(t('codex.awaken'));
    expect(aw.pips).toEqual({ value: MAX_LEVEL, max: MAX_LEVEL });
    const as = viewOption({ kind: 'awakenSkill', id: skill.id, level: MAX_LEVEL });
    expect(as.bright).toBe(true);
    expect(as.mark?.label).toBe(t('codex.secret'));
    expect(as.banishable).toBe(false);
  });

  it('연장 바꾸기는 "바꿈"을 찍고, 더 보기 첫 줄에 바꾼다는 말을 둔다', () => {
    const v = viewOption({ kind: 'weaponSwap', id: weapon.id, level: 2 });
    expect(v.mark?.label).toBe(t('table.mark.swap'));
    expect(v.detail[0]).toBe(t('table.swapLine'));
    expect(v.detail.length).toBeLessThanOrEqual(3);
  });

  it('재주 바꿔 들기는 "바꿈"을 찍고, 내려놓는 재주를 그림 아래에 적는다', () => {
    const other = Skills.all().find((s) => s.id !== skill.id)!;
    const v = viewOption({ kind: 'skillSwap', id: skill.id, level: 3, from: other.id });
    expect(v.name).toBe(tx(skill.name));
    expect(v.line).toBe(tx(skill.desc));
    expect(v.mark?.label).toBe(t('table.mark.swap'));
    expect(v.gives).toBe(t('table.gives', { name: tx(other.name) }));
    expect(v.detail[0]).toBe(t('table.swapLine'));
    expect(v.pips).toEqual({ value: 3, max: MAX_LEVEL });
    expect(v.banishable).toBe(false);
    // 다른 고를 것에는 그런 쪽지가 없다
    expect(viewOption({ kind: 'weaponSwap', id: weapon.id, level: 2 }).gives).toBeUndefined();
  });

  it('연장 올리기는 단계를 붉은 테로 찍는다', () => {
    const v = viewOption({ kind: 'weaponUp', id: weapon.id, level: 3 });
    expect(v.mark).toEqual({ label: t('codex.level', { n: 3 }), cut: 'line' });
    expect(v.banishable).toBe(false);
  });

  it('올리기의 더 보기는 이 단계 뒤로 이어지는 단계들이다 (마지막 단계면 비어 있다)', () => {
    const v = viewOption({ kind: 'weaponUp', id: weapon.id, level: 2 });
    const want = [3, 4, 5]
      .filter((n) => n <= MAX_LEVEL && weapon.levels?.[n - 2])
      .slice(0, 3)
      .map((n) => t('table.upNext', { n, line: tx(weapon.levels![n - 2]!.desc) }));
    expect(v.detail).toEqual(want);
    expect(viewOption({ kind: 'weaponUp', id: weapon.id, level: MAX_LEVEL }).detail).toEqual([]);
    const up = viewOption({ kind: 'skillUp', id: skill.id, level: MAX_LEVEL - 1 });
    expect(up.detail.length).toBeLessThanOrEqual(1);
    for (const line of up.detail) expect(line.startsWith(t('table.upNext', { n: MAX_LEVEL, line: '' }))).toBe(true);
  });

  it('덤(홍시·엽전·복숭아)과 장터의 늘 있는 일은 그림 도장으로', () => {
    const heal = viewOption({ kind: 'boon', id: 'heal', level: 15 });
    expect(heal.name).toBe(t('table.boon.heal.name'));
    expect(heal.line).toContain('15');
    expect(viewOption({ kind: 'boon', id: 'coins', level: 20 }).icon).toEqual({ motif: 'coin' });
    expect(viewOption({ kind: 'boon', id: 'maxHp', level: 6 }).icon).toEqual({ motif: 'peach' });
    expect(viewOption({ kind: 'heal', id: 'heal', level: 40 }).line).toContain('40');
    expect(viewOption({ kind: 'removeCard', id: 'removeCard', level: 1 }).icon).toEqual({ motif: 'banish' });
    expect(viewOption({ kind: 'reroll', id: 'reroll', level: 1 }).icon).toEqual({ motif: 'reroll' });
  });

  it('정의를 찾지 못해도 던지지 않는다', () => {
    for (const kind of ['card', 'skill', 'skillUp', 'weaponUp', 'awakenWeapon', 'awakenSkill', 'weaponSwap', 'skillSwap'] as const) {
      const v = viewOption({ kind, id: 'no.such.thing', level: 2 } as UpgradeOption);
      expect(v.name).toBe(t('table.unknown'));
      expect(v.icon).toEqual({ motif: 'question' });
    }
  });

  it('등록된 모든 패·재주·연장이 이름과 한 줄을 갖는다 (34자 이하)', () => {
    const opts: UpgradeOption[] = [
      ...Cards.all().map((c): UpgradeOption => ({ kind: 'card', id: c.id, level: 1 })),
      ...Skills.all().flatMap((s): UpgradeOption[] => [1, 2, 3, 4, 5].map((n) => ({ kind: n === 1 ? 'skill' : 'skillUp', id: s.id, level: n }))),
      ...Weapons.all().flatMap((w): UpgradeOption[] => [2, 3, 4, 5].map((n) => ({ kind: 'weaponUp', id: w.id, level: n }))),
    ];
    for (const o of opts) {
      const v = viewOption(o);
      expect(v.name.length, v.key).toBeGreaterThan(0);
      expect(v.name.length, v.key).toBeLessThanOrEqual(10);
      expect(v.line.length, v.key).toBeGreaterThan(0);
      expect(v.line.length, v.key).toBeLessThanOrEqual(34);
      expect(v.detail.length, v.key).toBeLessThanOrEqual(3);
    }
  });
});

describe('장터', () => {
  const item = (option: ShopItem['option'], price: number, sold = false): ShopItem => ({ option, price, sold });
  const w = { coins: 50, hp: 60, maxHp: 100, cards: 2 };

  it('못 사는 까닭은 팔림 → 체력 가득 → 버릴 패 없음 → 엽전 순으로 하나만', () => {
    const c = item({ kind: 'card', id: card.id, level: 1 }, 30);
    expect(buyBlock(c, w)).toBeNull();
    expect(buyBlock({ ...c, sold: true }, { ...w, coins: 0 })).toBe('sold');
    expect(buyBlock({ ...c, price: 51 }, w)).toBe('poor');
    const heal = item({ kind: 'heal', id: 'heal', level: 40 }, 999);
    expect(buyBlock(heal, { ...w, hp: 100 })).toBe('full');
    expect(buyBlock(heal, w)).toBe('poor');
    const rm = item({ kind: 'removeCard', id: 'removeCard', level: 1 }, 40);
    expect(buyBlock(rm, { ...w, cards: 0 })).toBe('noCards');
    expect(buyBlock(rm, w)).toBeNull();
  });

  it('못 사는 까닭은 한 줄로 적는다', () => {
    for (const b of ['poor', 'full', 'noCards'] as const) expect(blockLine(b).length).toBeGreaterThan(0);
    expect(blockLine(null)).toBe('');
  });
});

describe('사건', () => {
  const def: EventDef = {
    id: 'test.well',
    title: { ko: '마른 우물' },
    body: [{ ko: '우물이 말랐다.' }],
    icon: { motif: 'question' },
    choices: [
      { label: { ko: '내려가 본다' }, hint: { ko: '체력을 조금 잃는다' }, outcome: [] },
      { label: { ko: '엽전을 던진다' }, cost: 30, outcome: [] },
    ],
  };

  it('값이 있는 말은 엽전이 모자라면 고를 수 없다', () => {
    const poor = eventChoices(def, 10);
    expect(poor.map((c) => c.ok)).toEqual([true, false]);
    expect(poor[0]!.hint).toBe('체력을 조금 잃는다');
    expect(poor[1]!.cost).toBe(30);
    expect(eventChoices(def, 30).every((c) => c.ok)).toBe(true);
  });

  it('일어난 일: 잃은 것은 궂게, 얻은 것은 좋게', () => {
    expect(viewGain({ type: 'hurt', n: -10 }).tone).toBe('bad');
    expect(viewGain({ type: 'hurt', n: -10 }).text).toContain('10');
    expect(viewGain({ type: 'heal', n: 20 }).tone).toBe('good');
    expect(viewGain({ type: 'coins', n: 40 }).text).toContain('+40');
    expect(viewGain({ type: 'coins', n: -15 }).tone).toBe('bad');
    expect(viewGain({ type: 'maxHp', n: 6 }).icon).toEqual({ motif: 'peach' });
    const got = viewGain({ type: 'card', id: card.id });
    expect(got.card).toBe(card);
    expect(got.tone).toBe('good');
    expect(viewGain({ type: 'loseCard', id: card.id }).tone).toBe('bad');
    expect(viewGain({ type: 'card', id: 'no.such.card' }).card).toBeNull();
    expect(viewGain({ type: 'fight', elite: true }).text).toBe(t('table.event.gain.elite'));
    expect(viewGain({ type: 'mods', note: { ko: '밤이 길어졌다.' } }).tone).toBe('plain');
  });

  it('싸움이 따라오면 넘어가는 인장의 말이 달라진다', () => {
    expect(leadsToFight(undefined)).toBe(false);
    expect(leadsToFight([{ type: 'coins', n: 5 }])).toBe(false);
    expect(leadsToFight([{ type: 'coins', n: 5 }, { type: 'fight', elite: false }])).toBe(true);
  });

  it('「체력 +0」처럼 바뀐 것 없는 숫자는 적지 않는다 (체력이 가득할 때 되찾기)', () => {
    const shown = shownGains([
      { type: 'heal', n: 0 },
      { type: 'hurt', n: 0.2 },
      { type: 'coins', n: 0 },
      { type: 'heal', n: 12 },
      { type: 'fight', elite: false },
      { type: 'mods', note: { ko: '웃는 얼굴. 운 +0.3' } },
    ]);
    expect(shown.map((g) => g.type)).toEqual(['heal', 'fight', 'mods']);
    expect(shownGains(undefined)).toEqual([]);
    expect(shownGains([{ type: 'heal', n: 0 }]).map((g) => viewGain(g).text)).not.toContain('체력 +0');
  });

  it('더 보기: outcome 을 story.md §0 의 말로 푼다', () => {
    expect(eventChoiceDetail({ outcome: [] })).toEqual([]);
    expect(eventChoiceDetail({ outcome: [{ type: 'hurt', pct: 0.1 }, { type: 'coins', add: 40 }] })).toEqual(['체력 -10% · 엽전 +40']);
    expect(eventChoiceDetail({ outcome: [{ type: 'heal', pct: 0.25 }] })).toEqual(['체력 +25%']);
    expect(eventChoiceDetail({ outcome: [{ type: 'maxHp', add: 12 }, { type: 'feathers', add: 6 }] })).toEqual(['최대 체력 +12 · 깃털 +6']);
    expect(eventChoiceDetail({ outcome: [{ type: 'coins', add: -15 }] })).toEqual(['엽전 -15']);
    expect(eventChoiceDetail({ outcome: [{ type: 'card', rank: 'kkut' }] })).toEqual(['열끗 패 1장']);
    expect(eventChoiceDetail({ outcome: [{ type: 'card', rank: 'tti', suit: 'moon' }] })).toEqual(['달 기운 띠 패 1장']);
    expect(eventChoiceDetail({ outcome: [{ type: 'card', id: card.id }] })).toEqual([`패 「${tx(card.name)}」 1장`]);
    expect(eventChoiceDetail({ outcome: [{ type: 'loseCard' }, { type: 'skillUp' }, { type: 'weaponUp' }] })).toEqual(['가진 패 1장을 잃는다 · 재주 1단계 · 연장 1단계']);
    // 거듭 오르면 한 마디로 모은다 (굿마당의 「45%: 재주 2단계」)
    expect(eventChoiceDetail({ outcome: [{ type: 'skillUp' }, { type: 'hurt', pct: 0.1 }, { type: 'skillUp' }, { type: 'weaponUp' }, { type: 'weaponUp' }, { type: 'weaponUp' }] })).toEqual([
      '재주 2단계 · 체력 -10% · 연장 3단계',
    ]);
    expect(eventChoiceDetail({ outcome: [{ type: 'chance', p: 0.45, win: [{ type: 'skillUp' }, { type: 'skillUp' }], lose: [{ type: 'hurt', pct: 0.25 }] }] })).toEqual([
      '45%: 재주 2단계',
      '아니면: 체력 -25%',
    ]);
    expect(eventChoiceDetail({ outcome: [{ type: 'mods', mods: [], note: { ko: '웃는 얼굴. 운 +0.3' } }] })).toEqual(['운 +0.3']);
    expect(eventChoiceDetail({ outcome: [{ type: 'lore', id: 'x' }] })).toEqual(['도감에 이야기가 적힌다']);
    expect(eventChoiceDetail({ outcome: [{ type: 'fight' }] })).toEqual(['닭 무리와 싸운다']);
    expect(eventChoiceDetail({ outcome: [{ type: 'fight', elite: true }] })).toEqual(['이름난 닭과 싸운다']);
    for (const named of Enemies.all()) {
      const name = tx(named.name);
      const line = eventChoiceDetail({ outcome: [{ type: 'fight', enemy: named.id }] })[0];
      expect(line).toBe(`${name}${endsInBatchim(name) ? '과' : '와'} 싸운다`);
    }
  });

  it('더 보기: 확률은 「p%: 좋은 쪽」 「아니면: 나쁜 쪽」 두 줄', () => {
    expect(
      eventChoiceDetail({
        outcome: [{ type: 'loseCard' }, { type: 'chance', p: 0.35, win: [{ type: 'card', rank: 'kkut' }], lose: [{ type: 'card', rank: 'tti' }] }],
      }),
    ).toEqual(['가진 패 1장을 잃는다', '35%: 열끗 패 1장', '아니면: 띠 패 1장']);
    expect(eventChoiceDetail({ outcome: [{ type: 'chance', p: 0.5, win: [{ type: 'heal', pct: 0.3 }], lose: [] }] })).toEqual(['50%: 체력 +30%', '아니면: 아무 일도 없다']);
  });

  it('받침에 따라 과/와', () => {
    expect(endsInBatchim('닭')).toBe(true);
    expect(endsInBatchim('병아리')).toBe(false);
    expect(endsInBatchim('X')).toBe(true);
  });

  it('진짜 사건 전부: 더 보기는 세 줄까지, 줄마다 34자 아래, 확률은 짝으로', () => {
    expect(Events.all().length).toBeGreaterThan(0);
    for (const ev of Events.all()) {
      ev.choices.forEach((c, i) => {
        const lines = eventChoiceDetail(c);
        const where = `${ev.id} #${i}`;
        expect(lines.length, where).toBeLessThanOrEqual(EVENT_DETAIL_LINES);
        for (const l of lines) expect([...l].length, `${where}: ${l}`).toBeLessThanOrEqual(34);
        // 잘려 나간 확률 줄이 없다 (확률 하나는 두 줄)
        const chances = c.outcome.filter((o) => o.type === 'chance').length;
        const plain = c.outcome.some((o) => o.type !== 'chance') ? 1 : 0;
        expect(lines.length, where).toBe(plain + chances * 2);
        // 숫자가 걸린 말은 더 보기가 비지 않는다
        if (c.outcome.length > 0) expect(lines.length, where).toBeGreaterThan(0);
      });
    }
  });

  it('수는 부호를 붙여 적는다', () => {
    expect(signed(3)).toBe('+3');
    expect(signed(-3)).toBe('-3');
    expect(signed(0)).toBe('0');
    expect(signed(2.6)).toBe('+3');
  });
});

describe('쉼터', () => {
  const offer = (o: Partial<RestOffer>): RestOffer => ({ kind: 'rest', canHeal: true, canTrain: true, train: null, ...o });

  it('쉬지 못하는 까닭: 체력이 가득한가, 이 밤의 변덕인가', () => {
    expect(restViews(offer({ canHeal: true }), 40, 100).heal.line).toBe(t('table.rest.healLine'));
    expect(restViews(offer({ canHeal: false }), 100, 100).heal.line).toBe(t('table.rest.full'));
    expect(restViews(offer({ canHeal: false }), 40, 100).heal.line).toBe(t('table.rest.barred'));
  });

  it('단련은 무엇이 몇 단이 되는지 적고, 올릴 것이 없으면 그렇다고 적는다', () => {
    const tr = restViews(offer({ train: { kind: 'weaponUp', id: weapon.id, level: 3 } }), 40, 100).train;
    expect(tr.line).toContain('3');
    expect(tr.pips).toEqual({ value: 3, max: MAX_LEVEL });
    const none = restViews(offer({ canTrain: false, train: null }), 40, 100).train;
    expect(none.line).toBe(t('table.rest.none'));
    expect(none.icon).toEqual({ motif: 'crossedtools' });
  });
});

describe('그 밖', () => {
  it('숫자 키 (숫자 줄·숫자판) 1..9 → 0..8', () => {
    expect(digitIndex('Digit1')).toBe(0);
    expect(digitIndex('Numpad3')).toBe(2);
    expect(digitIndex('Digit9')).toBe(8);
    expect(digitIndex('Digit0')).toBe(-1);
    expect(digitIndex('KeyA')).toBe(-1);
  });

  it('보상 판의 옆줄은 어디서 받았는지에 따라 다르다', () => {
    const lines = (['fight', 'hunt', 'boss', 'chest'] as const).map(rewardLine);
    expect(new Set(lines).size).toBe(4);
    for (const l of lines) expect(l.length).toBeGreaterThan(0);
  });
});
