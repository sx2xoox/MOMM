import { useEffect, useRef } from 'preact/hooks';
import { game } from '@/game/bridge';
import { tx } from '@/i18n';
import { t } from '@/i18n/ko';
import type { UiKey } from '@/i18n/ko';
import { ALT_WEAPON_EVERY, DEPTH_MAX, dailyWhims, titleIndex } from '@/meta';
import { ELEMENT_COLOR } from '@/render/palette';
import { Achievements, Characters, Mutators, Weapons } from '@/sim/registry';
import { DEPTH_FEATHERS } from '@/sim/run';
import type { CharacterDef, MutatorDef } from '@/sim/types';
import { Button, Glyph, IconTile, Meter, markOf, Seal, SubjectCanvas, Toggle, Upright, tipProps } from '../../components';
import type { TipContent } from '../../components';
import { departTools, extrasOpen, featherMul, resolveWeapon, signedPercent, whimBounty, whimGroups } from '../../logic/depart';
import type { WhimGroup } from '../../logic/depart';
import { meta } from '../../meta';
import { departMode } from '../../state';
import './Depart.css';

const MODES = ['story', 'endless', 'daily'] as const;

/** 변덕 갈래의 머리 */
const WHIM_HEADS: Record<WhimGroup, UiKey> = { hard: 'depart.whimHard', side: 'depart.whimSide', easy: 'depart.whimEasy' };

const lines = (d?: ReadonlyArray<{ ko: string; en?: string }>): string[] => (d ?? []).map((l) => tx(l));

/** 아직 오지 않은 밤손님: 무엇을 해내면 오는지만 귀띔한다 */
function lockedTip(def: CharacterDef): TipContent {
  const feat = def.unlock ? Achievements.find(def.unlock) : undefined;
  if (!feat || feat.hidden) return { name: t('depart.lockedName'), desc: t('depart.unlockUnknown') };
  return { name: t('depart.lockedName'), desc: t('depart.unlockAfter', { name: tx(feat.name) }), detail: [tx(feat.desc)] };
}

/** 잠긴 변덕: 여는 업적이 시키는 일을 그대로 귀띔한다 (MutatorDef.unlock). 업적 이름만으로는 무엇을 할지 모른다 */
function whimLockedTip(def: MutatorDef): TipContent {
  const feat = def.unlock ? Achievements.find(def.unlock) : undefined;
  const desc = !feat || feat.hidden ? t('depart.whimLockedUnknown') : t('depart.whimLockedAfter', { desc: tx(feat.desc) });
  return { name: tx(def.name), desc, detail: [tx(def.desc)] };
}

/**
 * 출발: 누가, 무엇을 들고, 어떤 밤으로 가는가. 정하고 나면 붉은 인장을 누른다.
 * 밤을 한 번 지키기 전에는 밤손님만 고르면 된다 — 깊이와 변덕은 그 뒤에 열린다.
 */
export function Depart() {
  const save = meta.save.value;
  const chars = Characters.all();
  const freshAtOpen = useRef(save.fresh.filter((id) => Characters.has(id)));
  useEffect(() => {
    for (const id of freshAtOpen.current) meta.clearFresh(id);
  }, []);

  if (chars.length === 0) return <p class="page-empty">{t('depart.empty')}</p>;

  const isOpen = (c: CharacterDef): boolean => meta.isUnlocked(c);
  const chosen = chars.find((c) => c.id === save.last.charId && isOpen(c)) ?? chars.find(isOpen) ?? chars[0]!;
  const mastery = meta.masteryInfo(chosen.id);

  // 숙련이 연 연장은 연장 제 잠금과 상관없이 든다 (meta §5.3)
  const tools = departTools(chosen, meta.altWeaponsUnlocked(chosen.id), ALT_WEAPON_EVERY, (id) => Weapons.find(id));
  const weaponId = resolveWeapon(tools, save.last.weaponId);
  const weapon = tools.find((c) => c.id === weaponId)?.def;

  const extras = extrasOpen(save.counters);
  const mode = extras ? departMode.value : 'story';
  const deepest = meta.maxDepth();
  const depth = extras ? Math.min(Math.max(0, save.last.depth), deepest) : 0;
  const whimDefs = Mutators.all().filter((m) => m.kind === 'whim');
  // 밤을 한 번 지키기 전에는 잠긴 변덕을 늘어놓지 않는다: 풀린 것이 있을 때만 그것만 보인다 (나머지는 depart.gate 한 줄이 말한다)
  const listedWhims = extras ? whimDefs : whimDefs.filter((w) => meta.isUnlocked(w));
  // 변덕은 저마다 여는 업적이 있다(MutatorDef.unlock). 풀린 것만 켤 수 있다
  const whims = save.last.whims.filter((id) => whimDefs.some((w) => w.id === id && meta.isUnlocked(w)));
  // 오늘 밤은 고르지 않는다: 그날의 씨앗이 켠 변덕 둘 (잠긴 것도 나온다)
  const daily = mode === 'daily' ? dailyWhims(meta.dailySeed()) : null;
  const shownWhims = daily ?? whims;
  const bounty = whimBounty(whimDefs, shownWhims);
  // 숙련 12 · 15 · 20 의 칭호 (가장 높은 것 하나)
  const titleAt = titleIndex(mastery.level);
  const title = titleAt >= 0 ? chosen.titles?.[titleAt] : undefined;
  const depthDef = Mutators.all().find((m) => m.kind === 'depth' && m.depth === depth);
  // 깊이 숫자와 그 줄의 풍선: 이 깊이가 더하는 것의 이름 · 한 줄 · 더 보기 (변덕 칸과 같은 꼴)
  const depthTip: TipContent =
    depth > 0 && depthDef
      ? { name: t('depart.depthName', { n: depth, name: tx(depthDef.name) }), desc: tx(depthDef.desc), detail: lines(depthDef.detail) }
      : { name: `${t('depart.depthLabel')} ${depth}`, desc: t('depart.depthBase') };
  // 깊이 하나에 깃털 +12% (meta.md §0): 「깃털 ×1.36」
  const feathers = t('depart.depthFeathers', { x: featherMul(depth, DEPTH_FEATHERS) });

  const pick = (c: CharacterDef): void => {
    if (isOpen(c)) meta.setLast({ charId: c.id, weaponId: null });
  };
  const setDepth = (d: number): void => meta.setLast({ depth: Math.min(deepest, Math.max(0, d)) });
  const toggleWhim = (id: string, on: boolean): void => meta.setLast({ whims: on ? [...whims, id] : whims.filter((w) => w !== id) });

  const go = (): void => {
    meta.setLast({ charId: chosen.id, weaponId, depth, whims });
    game.startRun({ charId: chosen.id, weaponId, depth, whims, mode, seed: mode === 'daily' ? meta.dailySeed() : undefined });
  };

  return (
    <div class={`depart ${extras ? '' : 'depart--first'}`}>
      <section class="depart__roster" aria-label={t('depart.guestsLabel')}>
        <ul class="scroll xscroll">
          {chars.map((c) => {
            const open = isOpen(c);
            const name = tx(c.name);
            return (
              <li key={c.id}>
                <IconTile
                  icon={{ motif: c.id }}
                  size="lg"
                  label={open ? name : t('depart.lockedName')}
                  locked={!open}
                  selected={c.id === chosen.id}
                  onPress={() => pick(c)}
                  tip={open ? { name, desc: tx(c.epithet) } : lockedTip(c)}
                >
                  {open && freshAtOpen.current.includes(c.id) && <Seal label={t('seal.fresh')} size="xs" class="depart__fresh" stampIn />}
                </IconTile>
              </li>
            );
          })}
        </ul>
      </section>

      <section class="depart__guest" aria-label={tx(chosen.name)}>
        <div class="depart__portrait">
          <SubjectCanvas subject={{ kind: 'guest', id: chosen.id }} live class="depart__figure" />
          <div class="depart__name">
            <h2 class="ink-rough" aria-label={tx(chosen.name)}>
              <Upright text={tx(chosen.name)} />
            </h2>
            <p>{tx(chosen.epithet)}</p>
            {title && <p class="depart__title">{tx(title)}</p>}
          </div>
        </div>
        <div class="depart__blurb">
          {chosen.blurb.slice(0, 2).map((l, i) => (
            <p key={i}>{tx(l)}</p>
          ))}
        </div>

        <dl class="depart__kit">
          <div>
            <dt>{t('depart.passive')}</dt>
            <dd>
              <IconTile
                icon={{ motif: chosen.id, variant: 1 }}
                size="sm"
                label={tx(chosen.passive.name)}
                tip={{ name: tx(chosen.passive.name), desc: tx(chosen.passive.desc), detail: lines(chosen.passive.detail) }}
              />
              <span>{tx(chosen.passive.name)}</span>
            </dd>
          </div>
          <div>
            <dt>{t('depart.active')}</dt>
            <dd>
              <IconTile
                icon={chosen.active.icon}
                size="sm"
                label={tx(chosen.active.name)}
                tip={{ name: tx(chosen.active.name), desc: tx(chosen.active.desc), detail: lines(chosen.active.detail) }}
              />
              <span>{tx(chosen.active.name)}</span>
            </dd>
          </div>
          {tools.length > 0 && (
            <div class="depart__tools">
              <dt>{t('depart.tool')}</dt>
              <dd>
                {tools.map((c) => (
                  <IconTile
                    key={c.id}
                    icon={c.def.icon}
                    size="sm"
                    label={c.open ? tx(c.def.name) : t('depart.toolLockedName')}
                    band={ELEMENT_COLOR[c.def.element]}
                    mark={markOf(c.def.element)}
                    locked={!c.open}
                    selected={c.id === weaponId}
                    onPress={() => c.open && meta.setLast({ charId: chosen.id, weaponId: c.id })}
                    tip={
                      c.open
                        ? { name: tx(c.def.name), desc: tx(c.def.desc), detail: lines(c.def.detail) }
                        : { name: t('depart.toolLockedName'), desc: t('depart.toolLocked', { n: c.need }) }
                    }
                  />
                ))}
                {weapon && <span>{tx(weapon.name)}</span>}
              </dd>
            </div>
          )}
        </dl>

        <div class="depart__mastery" tabIndex={0} {...tipProps({ name: t('depart.mastery', { n: mastery.level }), desc: t('depart.masteryTip') })}>
          <span>{t('depart.mastery', { n: mastery.level })}</span>
          <Meter value={mastery.into} max={mastery.need} size="sm" label={t('depart.mastery', { n: mastery.level })} />
        </div>
      </section>

      <section class="depart__terms">
        <div class="depart__block">
          <h3>{t('depart.modeLabel')}</h3>
          <div class="depart__modes">
            {MODES.map((m) => {
              const locked = !extras && m !== 'story';
              return (
                <span key={m} class={`depart__mode ${mode === m ? 'is-on' : ''}`}>
                  <Button
                    active={mode === m}
                    disabled={locked}
                    onPress={() => (departMode.value = m)}
                    tip={locked ? { name: t(`mode.${m}` as UiKey), desc: t('depart.modeGate'), detail: [t(`mode.${m}Line` as UiKey)] } : null}
                  >
                    {t(`mode.${m}` as UiKey)}
                  </Button>
                </span>
              );
            })}
          </div>
          <p class="depart__line">
            {t(`mode.${mode}Line` as UiKey)}
            {mode === 'daily' && meta.dailyDone() && <Seal label={t('seal.gone')} size="sm" cut="line" class="depart__gone" />}
          </p>
        </div>

        {extras ? (
          <>
            <div class="depart__block">
              <h3>{t('depart.depthLabel')}</h3>
              <div class="depart__depth">
                <button type="button" class="stepbtn" aria-label={t('depart.depthLess')} aria-disabled={depth <= 0 ? 'true' : undefined} onClick={() => setDepth(depth - 1)}>
                  <Glyph name="minus" />
                </button>
                <output class="depart__depthnum num ink-rough" aria-label={`${t('depart.depthLabel')} ${depth}`} tabIndex={0} {...tipProps(depthTip)}>
                  {depth}
                </output>
                <button
                  type="button"
                  class="stepbtn"
                  aria-label={t('depart.depthMore')}
                  aria-disabled={depth >= deepest ? 'true' : undefined}
                  onClick={() => setDepth(depth + 1)}
                  {...tipProps(depth >= deepest && depth < DEPTH_MAX ? { name: `${t('depart.depthLabel')} ${depth + 1}`, desc: t('depart.depthNeed', { n: depth }) } : null)}
                >
                  <Glyph name="plus" />
                </button>
                {depth > 0 && (
                  <span
                    class="depart__depthfeather num"
                    tabIndex={0}
                    aria-label={feathers}
                    {...tipProps({ name: feathers, desc: t('depart.depthFeathersTip', { pct: Math.round(DEPTH_FEATHERS * 100) }) })}
                  >
                    <Glyph name="feather" /> ×{featherMul(depth, DEPTH_FEATHERS)}
                  </span>
                )}
              </div>
              <p class="depart__line" {...tipProps(depthTip)}>
                {depth === 0 || !depthDef ? t('depart.depthBase') : tx(depthDef.desc)}
              </p>
            </div>
          </>
        ) : (
          <p class="depart__gate">{t('depart.gate')}</p>
        )}

        {listedWhims.length > 0 && (
          <div class="depart__block depart__block--whims">
            <h3>
              {t('depart.whimsLabel')}
              {bounty !== 0 && (
                <span class="depart__bounty num" tabIndex={0} {...tipProps({ name: t('depart.bounty', { pct: signedPercent(bounty) }), desc: t('depart.bountyTip') })}>
                  <Glyph name="feather" /> {signedPercent(bounty)}
                </span>
              )}
            </h3>
            <ul class="depart__whims scroll">
              {whimGroups(listedWhims).map((g) => (
                <li key={g.key} class="depart__whimgroup">
                  <h4 class="depart__whimhead">{t(WHIM_HEADS[g.key])}</h4>
                  <ul>
                    {g.whims.map((w) => {
                      const open = meta.isUnlocked(w);
                      return (
                        <li key={w.id}>
                          <Toggle
                            checked={shownWhims.includes(w.id)}
                            onChange={(on) => toggleWhim(w.id, on)}
                            disabled={daily !== null || !open}
                            label={tx(w.name)}
                            note={w.bounty ? signedPercent(w.bounty) : undefined}
                            tip={
                              daily !== null
                                ? { name: tx(w.name), desc: daily.includes(w.id) ? t('depart.whimDaily') : tx(w.desc), detail: lines(w.detail) }
                                : open
                                  ? { name: tx(w.name), desc: tx(w.desc), detail: lines(w.detail) }
                                  : whimLockedTip(w)
                            }
                          />
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div class="depart__go">
          <Seal label={t('depart.go')} size="lg" onPress={go} autoFocus />
        </div>
      </section>
    </div>
  );
}
