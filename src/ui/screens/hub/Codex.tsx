import type { ComponentChildren, JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { hashString } from '@/core/rng';
import { tx } from '@/i18n';
import { ko, t } from '@/i18n/ko';
import type { UiKey } from '@/i18n/ko';
import { ELEMENT_COLOR } from '@/render/palette';
import type { IconSpec } from '@/render/look';
import { Achievements, Bosses, Cards, Characters, Enemies, Lores, Sets, Skills, Stories, Weapons } from '@/sim/registry';
import type { BossDef, CardDef, CharacterDef, Described, Element, EnemyDef, EnemyTier, LText, SetDef, SkillDef, Suit, WeaponDef } from '@/sim/types';
import { Blot, HwatuCard, IconTile, Rich, SuitBadge, markOf, Seal, SubjectCanvas, TextTabs, tipProps } from '../../components';
import type { MarkKind, TipContent } from '../../components';
import { LORE_BOSS, LORE_KILLS, byOrder, comma, loreProgress, parseWhen } from '../../logic/codex';
import { HIDDEN_BOSS } from '@/sim/run';
import { meta } from '../../meta';
import { uiSound } from '../../sound';
import { CODEX_TABS, codexPick, codexTab } from '../../state';
import type { CodexTab } from '../../state';
import type { Subject } from '../../subjects';

// ── 한 항목 ─────────────────────────────────────────────────────────────────

interface ThumbProps {
  selected: boolean;
  fresh: boolean;
  onPress: () => void;
}

interface Entry {
  id: string;
  /** 아는가 (모르면 먹 얼룩으로 보인다) */
  known: boolean;
  /** 묶음 머리: 패의 기운, 닭의 급, 우두머리의 경 */
  group?: string;
  /** 묶음 머리 앞의 기운 표 (패) */
  groupMark?: MarkKind;
  thumb: (p: ThumbProps) => JSX.Element;
  detail: () => JSX.Element;
  /** 모를 때 쪽에 적을 한 줄 (기본: 아직 만나지 못했다) */
  hint?: string;
}

interface Book {
  /** tiles 그림 칸 · rows 글줄 */
  layout: 'tiles' | 'rows';
  entries: Entry[];
}

const count = (key: string): number => meta.save.value.counters[key] ?? 0;
const lines = (d?: readonly LText[]): string[] => (d ?? []).map((l) => tx(l));
const unknownTip = (): TipContent => ({ name: t('codex.unseenName'), desc: t('codex.unseen') });
const elementName = (el: Element): string | null => (el === 'phys' ? null : t(`suit.${el}` as UiKey));
const FRESH = (): JSX.Element => <Seal label={t('seal.fresh')} size="xs" class="codex__fresh" />;

// ── 목록의 칸 ───────────────────────────────────────────────────────────────

/** 닭·우두머리처럼 도안 대신 생김새로 그리는 것의 칸 */
function SubjectTile({ subject, label, unseen, tip, selected, fresh, onPress }: ThumbProps & { subject: Subject; label: string; unseen: boolean; tip: TipContent }) {
  return (
    <button
      type="button"
      class={`tile tile--md tile--press tile--subject ${unseen ? 'is-unseen' : ''} ${selected ? 'is-selected' : ''}`}
      aria-label={label}
      aria-pressed={selected}
      onClick={() => {
        uiSound('tap');
        onPress();
      }}
      {...tipProps(tip)}
    >
      <span class="tile__face">{unseen ? <Blot seed={hashString(subject.id)} class="tile__blot" /> : <SubjectCanvas subject={subject} class="tile__icon" />}</span>
      {fresh && <FRESH />}
    </button>
  );
}

/** 글줄로 서는 것(족보, 이야기)의 한 줄 */
function RowThumb({ name, note, unseen, selected, fresh, onPress }: ThumbProps & { name: string; note?: string; unseen: boolean }) {
  return (
    <button
      type="button"
      class={`crow ${unseen ? 'is-unseen' : ''} ${selected ? 'is-selected' : ''}`}
      aria-pressed={selected}
      onClick={() => {
        uiSound('tap');
        onPress();
      }}
    >
      <span class="crow__name">{name}</span>
      {note && <span class="crow__note">{note}</span>}
      {fresh && <FRESH />}
    </button>
  );
}

// ── 쪽의 토막들 ─────────────────────────────────────────────────────────────

function Head({ art, kicker, name, sub, children }: { art?: ComponentChildren; kicker?: string | null; name: string; sub?: string | null; children?: ComponentChildren }) {
  return (
    <header class="entry__head">
      {art && <div class="entry__art">{art}</div>}
      <div class="entry__title">
        {kicker && <p class="entry__kicker">{kicker}</p>}
        <h2>{name}</h2>
        {sub && (
          <p class="entry__sub">
            <Rich text={sub} />
          </p>
        )}
        {children}
      </div>
    </header>
  );
}

function Sec({ title, children }: { title?: string; children: ComponentChildren }) {
  return (
    <section class="entry__sec">
      {title && <h3>{title}</h3>}
      {children}
    </section>
  );
}

/** 자세한 줄들. 도감에서는 누르고 있지 않아도 다 보인다 */
function Detail({ of }: { of?: readonly LText[] }) {
  const ls = lines(of);
  if (ls.length === 0) return null;
  return (
    <ul class="entry__lines">
      {ls.map((l, i) => (
        <li key={i}>
          <Rich text={l} />
        </li>
      ))}
    </ul>
  );
}

function Trait({ title, icon, d, note }: { title: string; icon: IconSpec; d: Described; note?: string }) {
  return (
    <Sec title={title}>
      <div class="trait">
        <IconTile icon={icon} size="sm" label={tx(d.name)} />
        <div>
          <p class="trait__name">
            <strong>{tx(d.name)}</strong>
            {note && <span class="num">{note}</span>}
          </p>
          <p>
            <Rich text={tx(d.desc)} />
          </p>
        </div>
      </div>
      <Detail of={d.detail} />
    </Sec>
  );
}

function Stats({ rows }: { rows: ReadonlyArray<readonly [string, number | string]> }) {
  return (
    <dl class="entry__stats">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd class="num">{typeof v === 'number' ? comma(v) : v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Levels({ of }: { of: ReadonlyArray<{ desc: LText }> }) {
  return (
    <Sec title={t('codex.levels')}>
      <ol class="entry__levels">
        {of.map((lv, i) => (
          <li key={i}>
            <span class="num">{t('codex.level', { n: i + 2 })}</span>
            <Rich text={tx(lv.desc)} />
          </li>
        ))}
      </ol>
    </Sec>
  );
}

function Awaken({ title, of }: { title: string; of: { requires: string; name: LText; desc: LText } }) {
  const card = Cards.find(of.requires);
  const cardKnown = !!card && meta.hasSeen(card.id);
  return (
    <Sec title={title}>
      <div class="trait">
        {card && <HwatuCard card={card} size="sm" unseen={!cardKnown} tip={cardKnown ? { name: tx(card.name), desc: tx(card.desc) } : unknownTip()} />}
        <div>
          <p class="trait__name">
            <strong>{tx(of.name)}</strong>
          </p>
          <p>
            <Rich text={tx(of.desc)} />
          </p>
        </div>
      </div>
    </Sec>
  );
}

/** 뒷이야기. 열리지 않은 줄에는 얼마나 더 만나야 하는지만 적힌다 */
function Lore({ of, met, steps, need }: { of?: readonly LText[]; met: number; steps: readonly number[]; need: 'codex.loreNeedKills' | 'codex.loreNeedBoss' }) {
  const ls = lines(of);
  if (ls.length === 0) return null;
  const prog = loreProgress(ls.length, met, steps);
  return (
    <Sec title={t('codex.lore')}>
      <ol class="entry__lore">
        {ls.map((l, i) => (
          <li key={i} class={prog[i]!.open ? '' : 'is-closed'}>
            {prog[i]!.open ? l : t(need, { n: comma(prog[i]!.left) })}
          </li>
        ))}
      </ol>
    </Sec>
  );
}

function Unknown({ id, hint }: { id: string; hint?: string }) {
  return (
    <div class="entry__unknown">
      <Blot seed={hashString(id)} />
      <h2>{t('codex.unseenName')}</h2>
      <p>{hint ?? t('codex.unseen')}</p>
    </div>
  );
}

// ── 갈래마다의 책 ───────────────────────────────────────────────────────────

const openGuests = (): CharacterDef[] => Characters.all().filter((c) => meta.isUnlocked(c));

function guestHint(c: CharacterDef): string {
  const feat = c.unlock ? Achievements.find(c.unlock) : undefined;
  return feat && !feat.hidden ? t('depart.unlockAfter', { name: tx(feat.name) }) : t('depart.unlockUnknown');
}

function guests(): Book {
  return {
    layout: 'tiles',
    entries: Characters.all().map((c) => {
      const known = meta.isUnlocked(c);
      const name = tx(c.name);
      const mastery = meta.masteryInfo(c.id);
      return {
        id: c.id,
        known,
        hint: guestHint(c),
        thumb: (p) => (
          <IconTile
            icon={{ motif: c.id }}
            label={known ? name : t('depart.lockedName')}
            locked={!known}
            selected={p.selected}
            onPress={p.onPress}
            tip={known ? { name, desc: tx(c.epithet) } : { name: t('depart.lockedName'), desc: guestHint(c) }}
          >
            {p.fresh && <FRESH />}
          </IconTile>
        ),
        detail: () => (
          <>
            <Head art={<SubjectCanvas subject={{ kind: 'guest', id: c.id }} live />} kicker={tx(c.epithet)} name={name}>
              {c.blurb.slice(0, 2).map((l, i) => (
                <p key={i} class="entry__sub">
                  {tx(l)}
                </p>
              ))}
            </Head>
            <div class="entry__body scroll" tabIndex={0}>
              <Trait title={t('depart.passive')} icon={{ motif: c.id, variant: 1 }} d={c.passive} />
              <Trait title={t('depart.active')} icon={c.active.icon} d={c.active} note={t('codex.cooldown', { n: c.active.cooldown })} />
              <Stats
                rows={[
                  [t('codex.nights'), count(`char:${c.id}`)],
                  [t('codex.wins'), count(`win:${c.id}`)],
                  [t('codex.mastery'), mastery.level],
                ]}
              />
            </div>
          </>
        ),
      };
    }),
  };
}

function tools(): Book {
  const starters = new Set(openGuests().flatMap((c) => [c.weapon, ...meta.altWeaponsUnlocked(c.id)]));
  return {
    layout: 'tiles',
    entries: Weapons.all().map((w: WeaponDef) => {
      const known = meta.hasSeen(w.id) || starters.has(w.id);
      const name = tx(w.name);
      const band = ELEMENT_COLOR[w.element];
      return {
        id: w.id,
        known,
        thumb: (p) => (
          <IconTile icon={w.icon} label={known ? name : t('codex.unseenName')} unseen={!known} band={band} mark={markOf(w.element)} selected={p.selected} onPress={p.onPress} tip={known ? { name, desc: tx(w.desc) } : unknownTip()}>
            {p.fresh && <FRESH />}
          </IconTile>
        ),
        detail: () => (
          <>
            <Head art={<IconTile icon={w.icon} size="lg" label={name} band={band} mark={markOf(w.element)} />} kicker={elementName(w.element)} name={name} sub={tx(w.desc)} />
            <div class="entry__body scroll" tabIndex={0}>
              <Detail of={w.detail} />
              <Levels of={w.levels} />
              {w.awaken && <Awaken title={t('codex.awaken')} of={w.awaken} />}
              <Stats rows={[[t('codex.toolWins'), count(`weapon:${w.id}`)]]} />
            </div>
          </>
        ),
      };
    }),
  };
}

function skills(): Book {
  const starters = new Set(openGuests().flatMap((c) => (c.startSkill ? [c.startSkill] : [])));
  return {
    layout: 'tiles',
    entries: Skills.all().map((s: SkillDef) => {
      const known = meta.hasSeen(s.id) || starters.has(s.id);
      const name = tx(s.name);
      const band = ELEMENT_COLOR[s.element];
      const kicker = [elementName(s.element), t('codex.cooldown', { n: s.cooldown })].filter(Boolean).join(' · ');
      return {
        id: s.id,
        known,
        thumb: (p) => (
          <IconTile icon={s.icon} label={known ? name : t('codex.unseenName')} unseen={!known} band={band} mark={markOf(s.element)} selected={p.selected} onPress={p.onPress} tip={known ? { name, desc: tx(s.desc) } : unknownTip()}>
            {p.fresh && <FRESH />}
          </IconTile>
        ),
        detail: () => (
          <>
            <Head art={<IconTile icon={s.icon} size="lg" label={name} band={band} mark={markOf(s.element)} />} kicker={kicker} name={name} sub={tx(s.desc)} />
            <div class="entry__body scroll" tabIndex={0}>
              <Detail of={s.detail} />
              <Levels of={s.levels} />
              {s.awaken && <Awaken title={t('codex.secret')} of={s.awaken} />}
            </div>
          </>
        ),
      };
    }),
  };
}

const STACKS: Record<CardDef['rank'], number> = { pi: 5, tti: 3, kkut: 2, gwang: 1 };
const SUITS: readonly Suit[] = ['fire', 'frost', 'shock', 'poison', 'shadow', 'moon', 'wind', 'luck'];

const setKnown = (s: SetDef): boolean => meta.hasSeen(s.id) || count(`set:${s.id}`) > 0;
const setNeed = (s: SetDef): string => ('suit' in s.need ? t('codex.needSuit', { suit: t(`suit.${s.need.suit}` as UiKey), n: s.need.count }) : t('codex.needCards', { n: s.need.cards.length }));
const inSet = (s: SetDef, c: CardDef): boolean => ('suit' in s.need ? s.need.suit === c.suit : s.need.cards.includes(c.id));

function cards(): Book {
  const starters = new Set(openGuests().flatMap((c) => c.startCards ?? []));
  const all = Cards.all();
  const sorted = SUITS.flatMap((suit) => all.filter((c) => c.suit === suit));
  return {
    layout: 'tiles',
    entries: sorted.map((c) => {
      const known = meta.hasSeen(c.id) || starters.has(c.id);
      const name = tx(c.name);
      const kicker = `${t(`suit.${c.suit}` as UiKey)} · ${t(`rank.${c.rank}` as UiKey)}`;
      const partOf = Sets.all().filter((s) => inSet(s, c));
      return {
        id: c.id,
        known,
        group: t(`suit.${c.suit}` as UiKey),
        groupMark: c.suit,
        thumb: (p) => (
          <HwatuCard card={c} size="sm" unseen={!known} selected={p.selected} onPress={p.onPress} tip={known ? { name, desc: tx(c.desc) } : unknownTip()} />
        ),
        detail: () => (
          <>
            <Head art={<HwatuCard card={c} size="md" />} kicker={kicker} name={name} sub={tx(c.desc)} />
            <div class="entry__body scroll" tabIndex={0}>
              <Detail of={c.detail} />
              <p class="entry__note">{t('codex.stacks', { n: c.maxStacks ?? STACKS[c.rank] })}</p>
              {partOf.length > 0 && (
                <Sec title={t('codex.tab.sets')}>
                  <ul class="entry__chips">
                    {partOf.map((s) => (
                      <li key={s.id} class={setKnown(s) ? '' : 'is-unseen'}>
                        {setKnown(s) ? tx(s.name) : t('codex.unseenName')}
                      </li>
                    ))}
                  </ul>
                </Sec>
              )}
            </div>
          </>
        ),
      };
    }),
  };
}

function sets(): Book {
  return {
    layout: 'rows',
    entries: Sets.all().map((s) => {
      const known = setKnown(s);
      const name = tx(s.name);
      const need = s.need;
      const members = 'cards' in need ? need.cards.map((id) => Cards.find(id)).filter((c): c is CardDef => !!c) : [];
      return {
        id: s.id,
        known,
        thumb: (p) => <RowThumb {...p} name={known ? name : t('codex.unseenName')} note={known ? setNeed(s) : undefined} unseen={!known} />,
        detail: () => (
          <>
            <Head kicker={setNeed(s)} name={name} sub={tx(s.desc)}>
              {'suit' in need && <SuitBadge kind={need.suit} class="entry__suit" />}
            </Head>
            <div class="entry__body scroll" tabIndex={0}>
              {members.length > 0 && (
                <div class="entry__cards">
                  {members.map((c) => {
                    const seen = meta.hasSeen(c.id);
                    return <HwatuCard key={c.id} card={c} size="sm" unseen={!seen} tip={seen ? { name: tx(c.name), desc: tx(c.desc) } : unknownTip()} />;
                  })}
                </div>
              )}
              <Detail of={s.detail} />
              <Stats rows={[[t('codex.setMade'), count(`set:${s.id}`)]]} />
            </div>
          </>
        ),
      };
    }),
  };
}

const TIERS: readonly EnemyTier[] = ['fodder', 'grunt', 'heavy', 'elite'];

function hens(): Book {
  const all = Enemies.all();
  const sorted = TIERS.flatMap((tier) => all.filter((e) => e.tier === tier));
  return {
    layout: 'tiles',
    entries: sorted.map((e: EnemyDef) => {
      const kills = count(`kill:${e.id}`);
      const known = meta.hasSeen(e.id) || kills > 0;
      const name = tx(e.name);
      const tier = t(`codex.tier.${e.tier}` as UiKey);
      const subject: Subject = { kind: 'hen', id: e.id };
      return {
        id: e.id,
        known,
        group: tier,
        thumb: (p) => <SubjectTile {...p} subject={subject} label={known ? name : t('codex.unseenName')} unseen={!known} tip={known ? { name, desc: tx(e.blurb) } : unknownTip()} />,
        detail: () => (
          <>
            <Head art={<SubjectCanvas subject={subject} live />} kicker={tier} name={name} sub={tx(e.blurb)} />
            <div class="entry__body scroll" tabIndex={0}>
              <Stats rows={[[t('codex.kills'), kills]]} />
              <Lore of={e.lore} met={kills} steps={LORE_KILLS[e.tier]} need="codex.loreNeedKills" />
            </div>
          </>
        ),
      };
    }),
  };
}

const actName = (act: number): string => (act >= 1 && act <= 5 ? t(`act.a${act}` as UiKey) : t('codex.actHidden'));

function bosses(): Book {
  const all = Bosses.all();
  const sorted = [1, 2, 3, 4, 5, 0].flatMap((act) => all.filter((b) => b.act === act));
  return {
    layout: 'tiles',
    entries: sorted.map((b: BossDef) => {
      const downs = count(`boss:${b.id}`);
      const known = meta.hasSeen(b.id) || downs > 0;
      const name = tx(b.name);
      const subject: Subject = { kind: 'boss', id: b.id };
      return {
        id: b.id,
        known,
        group: actName(b.act),
        thumb: (p) => <SubjectTile {...p} subject={subject} label={known ? name : t('codex.unseenName')} unseen={!known} tip={known ? { name, desc: tx(b.title) } : unknownTip()} />,
        detail: () => (
          <>
            <Head art={<SubjectCanvas subject={subject} live />} kicker={tx(b.title)} name={name} sub={tx(b.blurb)} />
            <div class="entry__body scroll" tabIndex={0}>
              <Stats rows={[[t('codex.bossKills'), downs]]} />
              <Lore of={b.lore} met={downs} steps={LORE_BOSS} need="codex.loreNeedBoss" />
            </div>
          </>
        ),
      };
    }),
  };
}

/** 이야기 토막에는 제목이 없다. 언제 들은 말인지로 부른다 */
function taleName(when: string): string {
  const w = parseWhen(when);
  switch (w.kind) {
    case 'intro':
      return t('tale.intro');
    case 'act':
      return t('tale.act', { name: actName(w.act) });
    case 'boss': {
      // 어미는 쓰러지지 않는다: 도로 앉는다
      if (w.id === HIDDEN_BOSS) return t('tale.bossEomi');
      const b = Bosses.find(w.id);
      return b ? t('tale.boss', { name: tx(b.name) }) : t('tale.other');
    }
    case 'dawn':
      return w.n === 1 ? t('tale.dawnFirst') : t('tale.dawn', { n: w.n });
    case 'win':
      return w.n === 1 ? t('tale.winFirst') : t('tale.win', { n: w.n });
    case 'char': {
      const c = Characters.find(w.id);
      return c ? t('tale.char', { name: tx(c.name) }) : t('tale.other');
    }
    default:
      return t('tale.other');
  }
}

function Reading({ kicker, name, of }: { kicker: string; name: string; of: readonly LText[] }) {
  return (
    <>
      <Head kicker={kicker} name={name} />
      <div class="entry__body entry__body--read scroll" tabIndex={0}>
        {lines(of).map((l, i) => (
          <p key={i}>{l}</p>
        ))}
      </div>
    </>
  );
}

function tales(): Book {
  const told: Entry[] = byOrder(Stories.all()).map((s) => {
    const known = meta.storySeen(s.id);
    const name = taleName(s.when);
    return {
      id: s.id,
      known,
      group: t('codex.groupTales'),
      hint: t('codex.taleLocked'),
      thumb: (p) => <RowThumb {...p} name={known ? name : t('codex.taleLockedName')} unseen={!known} />,
      detail: () => <Reading kicker={t('codex.groupTales')} name={name} of={s.lines} />,
    };
  });
  const found: Entry[] = byOrder(Lores.all()).map((l) => {
    const known = meta.loreUnlocked(l.id);
    const name = tx(l.title);
    return {
      id: l.id,
      known,
      group: t('codex.groupLores'),
      hint: t('codex.taleLocked'),
      thumb: (p) => <RowThumb {...p} name={known ? name : t('codex.taleLockedName')} unseen={!known} />,
      detail: () => <Reading kicker={t('codex.groupLores')} name={name} of={l.lines} />,
    };
  });
  return { layout: 'rows', entries: [...told, ...found] };
}

const BOOKS: Record<Exclude<CodexTab, 'words'>, () => Book> = { guests, tools, skills, cards, sets, hens, bosses, tales };

/** 말풀이: 화면에 나오는 낱말의 뜻. 고를 것 없이 죽 읽는다 */
function Words() {
  const words = Object.values(ko.gloss);
  return (
    <div class="gloss scroll" tabIndex={0}>
      <dl>
        {words.map((w) => (
          <div key={w.word}>
            <dt>{w.word}</dt>
            <dd>{w.line}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** 새 소식이 어느 갈래에 있는가 */
function freshTabs(fresh: readonly string[]): Set<CodexTab> {
  const out = new Set<CodexTab>();
  for (const id of fresh) {
    if (Weapons.has(id)) out.add('tools');
    else if (Skills.has(id)) out.add('skills');
    else if (Cards.has(id)) out.add('cards');
    else if (Bosses.has(id)) out.add('bosses');
    else if (Enemies.has(id)) out.add('hens');
    else if (Lores.has(id) || Stories.has(id)) out.add('tales');
  }
  return out;
}

/**
 * 도감: 본 것만 적힌다. 왼쪽에서 고르면 오른쪽 쪽에 그것이 펼쳐진다.
 * 만나지 못한 것은 먹 얼룩으로 남아 있어서, 얼마나 더 남았는지는 알 수 있다.
 */
export function Codex() {
  const save = meta.save.value;
  const tab = codexTab.value;
  const book = tab === 'words' ? null : BOOKS[tab]();
  const entries = book?.entries ?? [];
  const pick = entries.find((e) => e.id === codexPick.value) ?? entries.find((e) => e.known) ?? entries[0];
  const fresh = save.fresh;
  const freshIn = freshTabs(fresh);

  // 펴 본 것은 새 소식에서 내린다
  const pickId = pick?.id;
  useEffect(() => {
    if (pickId && meta.save.value.fresh.includes(pickId)) meta.clearFresh(pickId);
  }, [pickId]);

  const groups: Array<{ name: string | undefined; mark?: MarkKind; items: Entry[] }> = [];
  for (const e of entries) {
    const last = groups[groups.length - 1];
    if (last && last.name === e.group) last.items.push(e);
    else groups.push({ name: e.group, mark: e.groupMark, items: [e] });
  }
  const knownCount = entries.filter((e) => e.known).length;

  return (
    <div class={`codex codex--${tab}`}>
      <header class="codex__bar">
        <TextTabs
          items={CODEX_TABS.map((id) => ({ id, label: t(`codex.tab.${id}` as UiKey), fresh: freshIn.has(id) && id !== tab }))}
          value={tab}
          onChange={(id) => {
            codexTab.value = id;
            codexPick.value = null;
          }}
          label={t('hub.tab.codex')}
        />
        {book && entries.length > 0 && (
          <p class="codex__count num" aria-label={t('codex.seenCount', { a: knownCount, b: entries.length })}>
            {t('codex.seenCount', { a: knownCount, b: entries.length })}
          </p>
        )}
      </header>

      {!book ? (
        <Words />
      ) : !pick ? (
        <p class="page-empty">{t('codex.empty')}</p>
      ) : (
        <div class="codex__split">
          <div class={`codex__list codex__list--${book.layout} scroll`}>
            {groups.map((g, gi) => (
              <section key={g.name ?? gi}>
                {g.name && (
                  <h3>
                    {g.mark && <SuitBadge kind={g.mark} class="codex__gmark" />}
                    {g.name}
                  </h3>
                )}
                <ul>
                  {g.items.map((e) => (
                    <li key={e.id}>{e.thumb({ selected: e.id === pick.id, fresh: fresh.includes(e.id) && e.id !== pick.id, onPress: () => (codexPick.value = e.id) })}</li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <article class={`entry ${pick.known ? '' : 'entry--unknown'}`} key={pick.id}>
            {pick.known ? pick.detail() : <Unknown id={pick.id} hint={pick.hint} />}
          </article>
        </div>
      )}
    </div>
  );
}
