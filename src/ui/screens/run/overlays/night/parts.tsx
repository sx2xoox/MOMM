/**
 * 밤길 덧판들이 함께 쓰는 조각: 구성 띠(연장·재주·패·족보), 경 이름, 칸 크기 재기, 첫 초점, 번쩍임 줄이기.
 * 덧판이 아니다(overlays/*.tsx 가 아니라 하위 폴더에 있어 등록소가 읽지 않는다).
 */
import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { tx } from '@/i18n';
import { t } from '@/i18n/ko';
import type { UiKey } from '@/i18n/ko';
import { ELEMENT_COLOR } from '@/render/palette';
import { Bosses, Cards, Characters, Sets, Skills, Stories, Weapons } from '@/sim/registry';
import { HIDDEN_BOSS } from '@/sim/run';
import type { LText, RunResult } from '@/sim/types';
import { HwatuCard, IconTile, Seal, markOf, tipProps } from '../../../../components';
import type { TipContent } from '../../../../components';
import { parseWhen } from '../../../../logic/codex';
import { meta } from '../../../../meta';
import { focusFirst, inputMode } from '../../../../nav';
import { reducedMotion } from '../../../../theme';
import { isAnyKey } from './logic';
import './parts.css';

/** 덧판이 보여 줄 구성. 판 중의 BuildView 와 판이 끝난 뒤의 RunResult.build 를 같은 꼴로 */
export interface BuildLike {
  charId: string;
  weapon: { id: string; level: number; awakened: boolean };
  skills: ReadonlyArray<{ id: string; level: number; awakened: boolean }>;
  cards: ReadonlyArray<{ id: string; stacks: number }>;
  sets: readonly string[];
  notes?: readonly LText[];
}

export function buildOfResult(b: RunResult['build']): BuildLike {
  return {
    charId: b.charId,
    weapon: { id: b.weapon.defId, level: b.weapon.level, awakened: b.weapon.awakened },
    skills: b.skills.map((s) => ({ id: s.defId, level: s.level, awakened: s.awakened })),
    cards: b.cards.map((c) => ({ id: c.defId, stacks: c.stacks })),
    sets: b.sets.slice(),
  };
}

export const lines = (list: readonly LText[] | undefined): string[] => (list ?? []).map((l) => tx(l)).filter(Boolean);

/** 경 이름: 초경 … 오경, 그 너머는 "오경 너머 n" */
export function actName(act: number): string {
  if (act >= 1 && act <= 5) return t(`act.a${act}` as UiKey);
  return t('night.map.lap', { n: Math.max(1, act - 5) });
}

/** 이야기 토막에는 제목이 없다. 언제 들은 말인지로 부른다 (도감과 같은 이름) */
export function taleName(storyId: string): string {
  const def = Stories.find(storyId);
  const w = parseWhen(def ? def.when : storyId);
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

/** 번쩍이거나 크게 움직이지 않게 해 달라고 했는가 (설정의 번쩍임 줄이기, 기기의 움직임 줄이기) */
export function calm(): boolean {
  return meta.save.value.settings.reduceFlash || reducedMotion();
}

/** 요소의 칸 크기(px). 바뀔 때마다 다시 그린다 */
export function useSize(ref: RefObject<HTMLElement | null>): { w: number; h: number } {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = (): void => {
      const r = el.getBoundingClientRect();
      const w = Math.round(r.width);
      const h = Math.round(r.height);
      setSize((s) => (s.w === w && s.h === h ? s : { w, h }));
    };
    read();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', read);
      return () => window.removeEventListener('resize', read);
    }
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

/** 덧판이 뜬 뒤 누름을 받기까지(ms). 싸우던 손이 그대로 눌러 버리지 않게, 그러나 기다린다고 느끼지 않을 만큼 */
export const ARM_MS = 220;

/** ARM_MS 가 지나면 true 가 되는 표. 다시 그리지 않고 읽는다 */
export function useArmed(ms = ARM_MS): { readonly current: boolean } {
  const armed = useRef(false);
  useEffect(() => {
    const id = window.setTimeout(() => (armed.current = true), ms);
    return () => window.clearTimeout(id);
  }, [ms]);
  return armed;
}

/** "아무 키나"에 드는 누름인가 (단추 위의 Enter·Space 는 단추에 맡긴다) */
export function advanceKey(ev: KeyboardEvent): boolean {
  const target = ev.target instanceof Element ? ev.target : null;
  const onButton = !!target?.closest('button, a, input, select, textarea, [role="button"]');
  return isAnyKey(ev, onButton);
}

/**
 * 덧판이 뜨면 그 안의 첫 자리(data-nav-default)에 초점을 둔다. key 가 바뀌어도 다시 둔다.
 * 마우스·터치로 하던 중이면 미리 두지 않는다 — 초점에 붙는 풍선이 길을 가린다. 키나 패드를 한 번 누르면 그때 둔다.
 * on 이 false 인 동안(위에 다른 덧판이 떠 있는 동안)은 두지 않는다.
 */
export function useFirstFocus(ref: RefObject<HTMLElement | null>, key: unknown = 0, on = true): void {
  const keys = inputMode.value === 'keys';
  useEffect(() => {
    if (!keys || !on) return;
    const id = requestAnimationFrame(() => {
      const el = ref.current;
      if (!el) return;
      const active = document.activeElement;
      // 이미 이 덧판 안에 초점이 있으면 그대로 둔다 (다시 그릴 때 초점이 튀지 않게)
      if (active && active !== document.body && el.contains(active)) return;
      focusFirst(el);
    });
    return () => cancelAnimationFrame(id);
  }, [ref, key, keys, on]);
}

// ── 구성 띠 ─────────────────────────────────────────────────────────────────

function levelLine(level: number, awakened: boolean): string {
  const lv = t('night.build.level', { n: level });
  return awakened ? `${lv} · ${t('night.build.awake')}` : lv;
}

function toolTip(def: { name: LText; desc: LText; detail?: LText[] }, level: number, awakened: boolean): TipContent {
  return { name: tx(def.name), desc: tx(def.desc), detail: [levelLine(level, awakened), ...lines(def.detail)] };
}

interface StripProps {
  build: BuildLike;
  /** sm 지도 띠·결과 장부 · md 멈춤 창 */
  size?: 'sm' | 'md';
  /** 사건이 남긴 보정 줄도 보인다 (멈춤 창) */
  notes?: boolean;
  class?: string;
}

/**
 * 구성 띠: 연장 · 재주 · 패 · 족보. 칸마다 올리면 이름과 한 줄, 더 보기에서 단계와 자세한 줄.
 */
export function BuildStrip({ build, size = 'sm', notes = false, class: cls }: StripProps) {
  const weapon = Weapons.find(build.weapon.id);
  const skills = build.skills.map((s) => ({ s, def: Skills.find(s.id) })).filter((x) => x.def);
  const cards = build.cards.map((c) => ({ c, def: Cards.find(c.id) })).filter((x) => x.def);
  const sets = build.sets.map((id) => Sets.find(id)).filter((d) => d !== undefined);
  const tile = size === 'md' ? 'md' : 'sm';
  const noteLines = notes ? lines(build.notes) : [];

  return (
    <div class={`nbuild nbuild--${size} ${cls ?? ''}`}>
      <div class="nbuild__kit" role="list" aria-label={t('codex.tab.tools')}>
        {weapon && (
          <span role="listitem" class="nbuild__slot">
            <IconTile
              icon={weapon.icon}
              size={tile}
              label={tx(weapon.name)}
              band={ELEMENT_COLOR[weapon.element]}
              mark={markOf(weapon.element)}
              pips={{ value: build.weapon.level, max: 5 }}
              tip={toolTip(weapon, build.weapon.level, build.weapon.awakened)}
            >
              {build.weapon.awakened && <Seal label={t('night.build.awake')} size="xs" cut="line" class="nbuild__awake" />}
            </IconTile>
          </span>
        )}
        {skills.map(({ s, def }) => (
          <span role="listitem" class="nbuild__slot" key={s.id}>
            <IconTile icon={def!.icon} size={tile} label={tx(def!.name)} band={ELEMENT_COLOR[def!.element]} mark={markOf(def!.element)} pips={{ value: s.level, max: 5 }} tip={toolTip(def!, s.level, s.awakened)}>
              {s.awakened && <Seal label={t('night.build.awake')} size="xs" cut="line" class="nbuild__awake" />}
            </IconTile>
          </span>
        ))}
      </div>
      <div class={`nbuild__cards ${cards.length === 0 ? 'is-empty' : ''}`} role="list" aria-label={t('codex.tab.cards')}>
        {cards.length === 0 ? (
          <span class="nbuild__none">{t('night.build.empty')}</span>
        ) : (
          cards.map(({ c, def }) => (
            <span role="listitem" class="nbuild__card" key={c.id}>
              <HwatuCard card={def!} size="sm" stacks={c.stacks} tip={{ name: tx(def!.name), desc: tx(def!.desc), detail: lines(def!.detail) }} />
            </span>
          ))
        )}
      </div>
      {sets.length > 0 && (
        <ul class="nbuild__sets" aria-label={t('codex.tab.sets')}>
          {sets.map((d) => (
            <li key={d!.id} tabIndex={0} {...tipProps({ name: tx(d!.name), desc: tx(d!.desc), detail: lines(d!.detail) })}>
              <Seal label={t('codex.tab.sets')} size="xs" cut="line" />
              <span>{tx(d!.name)}</span>
            </li>
          ))}
        </ul>
      )}
      {noteLines.length > 0 && (
        <div class="nbuild__notes">
          <h4>{t('night.build.notes')}</h4>
          <ul>
            {noteLines.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
