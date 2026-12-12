import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { GAME_ACTIONS, NICKNAME_MAX, UI_SCALE_MAX, UI_SCALE_MIN, defaultKeys } from '@/meta';
import type { GameAction, Settings as SettingsData } from '@/meta';
import { hasEnglish, t } from '@/i18n/ko';
import type { UiKey } from '@/i18n/ko';
import { Button, Glyph, KeyCap, Slider, TextTabs, Toggle, askConfirm, keyName, tipProps, toast } from '../../components';
import { MAX_KEYS_PER_ACTION, bindKey, mouseCode, unbindKey } from '../../logic/keys';
import { meta } from '../../meta';
import { uiSound } from '../../sound';
import { settingsGroup } from '../../state';
import type { SettingsGroup } from '../../state';

const GROUPS: readonly SettingsGroup[] = ['sound', 'screen', 'keys', 'name', 'save'];

type BoolKey = { [K in keyof SettingsData]-?: SettingsData[K] extends boolean ? K : never }[keyof SettingsData];

const set = (patch: Partial<SettingsData>): void => meta.setSettings(patch);

function Check({ k }: { k: BoolKey }) {
  const st = meta.save.value.settings;
  return <Toggle checked={st[k]} onChange={(on) => set({ [k]: on })} label={t(`settings.${k}` as UiKey)} />;
}

function Sound() {
  const st = meta.save.value.settings;
  return (
    <div class="set__rows">
      <Slider label={t('settings.master')} value={st.master} min={0} max={1} step={0.05} onChange={(v) => set({ master: v })} />
      <Slider label={t('settings.music')} value={st.music} min={0} max={1} step={0.05} onChange={(v) => set({ music: v })} />
      <Slider label={t('settings.sfx')} value={st.sfx} min={0} max={1} step={0.05} onChange={(v) => set({ sfx: v })} />
    </div>
  );
}

function Screen() {
  const st = meta.save.value.settings;
  return (
    <div class="set__rows">
      <Slider label={t('settings.uiScale')} value={st.uiScale} min={UI_SCALE_MIN} max={UI_SCALE_MAX} step={0.05} onChange={(v) => set({ uiScale: v })} />
      <Slider label={t('settings.shake')} value={st.shake} min={0} max={1} step={0.05} onChange={(v) => set({ shake: v })} />
      <Check k="reduceFlash" />
      <Check k="boldBullets" />
      <Check k="damageNumbers" />
      <Check k="showTimer" />
    </div>
  );
}

/** 키로 받은 마우스 누름이 그 아래 단추까지 눌러 버리지 않게, 뒤따라오는 click 한 번을 삼킨다 */
function swallowNextClick(): void {
  const types = ['click', 'auxclick', 'contextmenu'] as const;
  const off = (): void => {
    for (const type of types) window.removeEventListener(type, eat, true);
    window.clearTimeout(timer);
  };
  const eat = (ev: Event): void => {
    ev.preventDefault();
    ev.stopPropagation();
    off();
  };
  for (const type of types) window.addEventListener(type, eat, true);
  const timer = window.setTimeout(off, 800);
}

/** 조작: 손을 덜어 주는 것 둘과 키 배정. 키를 누르면 떼고, 더하기를 누른 뒤 원하는 키를 누르면 건다. */
function Keys() {
  const keys = meta.save.value.settings.keys;
  const [waiting, setWaiting] = useState<GameAction | null>(null);

  useEffect(() => {
    if (!waiting) return;
    const take = (code: string): void => {
      const next = bindKey(keys, waiting, code);
      if (next) {
        set({ keys: next });
        uiSound('toggle');
      } else {
        toast(t('settings.keyLast'));
        uiSound('deny');
      }
      setWaiting(null);
    };
    // 길잡이(화살표·Esc)보다 먼저 잡는다
    const onKey = (ev: KeyboardEvent): void => {
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.code === 'Escape') setWaiting(null);
      else if (ev.code) take(ev.code);
    };
    const onPointer = (ev: PointerEvent): void => {
      if (ev.pointerType !== 'mouse') {
        setWaiting(null);
        return;
      }
      ev.preventDefault();
      ev.stopPropagation();
      swallowNextClick();
      take(mouseCode(ev.button));
    };
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onPointer, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onPointer, true);
    };
  }, [waiting, keys]);

  const drop = (action: GameAction, index: number): void => {
    const next = unbindKey(keys, action, index);
    if (next) set({ keys: next });
    else toast(t('settings.keyLast'));
  };

  return (
    <div class="set__keys">
      <div class="set__rows set__assist">
        <Check k="autoAim" />
        <Check k="autoFire" />
      </div>
      <ul class="keys scroll">
        {GAME_ACTIONS.map((action) => {
          const mine = keys[action] ?? [];
          const label = t(`action.${action}` as UiKey);
          return (
            <li key={action} class={`keys__row ${waiting === action ? 'is-waiting' : ''}`}>
              <span class="keys__label">{label}</span>
              <span class="keys__caps">
                {mine.map((code, i) => (
                  <button
                    key={code}
                    type="button"
                    class="keys__cap"
                    aria-label={`${label}: ${keyName(code)}`}
                    onClick={() => drop(action, i)}
                    {...tipProps({ name: keyName(code), desc: t('settings.keyRemoveTip') })}
                  >
                    <KeyCap code={code} />
                  </button>
                ))}
                {waiting === action ? (
                  <span class="keys__wait" role="status">
                    {t('settings.keyWaiting')}
                  </span>
                ) : (
                  mine.length < MAX_KEYS_PER_ACTION && (
                    <button
                      type="button"
                      class="keys__add"
                      aria-label={`${label}: ${t('settings.keyAdd')}`}
                      onClick={() => setWaiting(action)}
                      {...tipProps({ name: t('settings.keyAdd'), desc: t('settings.keyAddTip') })}
                    >
                      <Glyph name="plus" />
                    </button>
                  )
                )}
              </span>
            </li>
          );
        })}
      </ul>
      <Button
        variant="quiet"
        onPress={() => {
          set({ keys: defaultKeys() });
          toast(t('settings.keysResetDone'));
        }}
      >
        {t('settings.keysReset')}
      </Button>
    </div>
  );
}

function Name() {
  const st = meta.save.value.settings;
  const [draft, setDraft] = useState(st.nickname);
  const commit = (): void => {
    const name = draft.trim();
    if (name && name !== st.nickname) set({ nickname: name });
    else setDraft(st.nickname);
  };
  const english = hasEnglish();
  return (
    <div class="set__rows">
      <label class="field">
        <span class="field__label">{t('settings.nickname')}</span>
        <input
          class="field__input"
          type="text"
          value={draft}
          maxLength={NICKNAME_MAX}
          spellcheck={false}
          autocomplete="off"
          onInput={(ev) => setDraft((ev.currentTarget as HTMLInputElement).value)}
          onBlur={commit}
          onKeyDown={(ev) => {
            if (ev.key === 'Enter') (ev.currentTarget as HTMLInputElement).blur();
          }}
        />
        <span class="field__hint">{t('settings.nicknameHint')}</span>
      </label>
      <div class="field">
        <span class="field__label">{t('settings.lang')}</span>
        <span class="field__choices">
          <Button active={st.lang === 'ko'} onPress={() => set({ lang: 'ko' })}>
            {t('settings.langKo')}
          </Button>
          <Button active={st.lang === 'en'} disabled={!english} onPress={() => set({ lang: 'en' })} tip={english ? null : { name: t('settings.langEn'), desc: t('settings.langSoon') }}>
            {t('settings.langEn')}
          </Button>
        </span>
      </div>
    </div>
  );
}

function Save() {
  const code = meta.exportCode();
  const out = useRef<HTMLTextAreaElement>(null);
  const [incoming, setIncoming] = useState('');
  const [undo, setUndo] = useState(false);

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(code);
      toast(t('settings.copied'));
    } catch {
      // 베끼기가 막힌 곳(끼워 넣은 창 등): 글을 골라 두고 손으로 베끼게 한다
      out.current?.focus();
      out.current?.select();
      toast(t('settings.copyByHand'));
    }
  };
  const bringIn = (): void => {
    if (meta.importCode(incoming.trim())) {
      setIncoming('');
      setUndo(true);
      toast(t('settings.imported'));
    } else {
      toast(t('settings.importBad'));
    }
  };
  const wipe = async (): Promise<void> => {
    const ok = await askConfirm({ title: t('settings.resetTitle'), body: t('settings.resetBody'), confirm: t('settings.resetYes') });
    if (!ok) return;
    meta.reset();
    setUndo(true);
    toast(t('settings.resetDone'));
  };
  const bringBack = (): void => {
    if (meta.restoreReplaced()) toast(t('settings.undone'));
    setUndo(false);
  };

  return (
    <div class="set__save">
      {!meta.persistent && <p class="set__notice">{t('settings.volatile')}</p>}
      <section class="field field--block">
        <h3 class="field__label">{t('settings.exportLabel')}</h3>
        <textarea ref={out} class="field__area field__area--out scroll" readOnly value={code} rows={3} spellcheck={false} aria-label={t('settings.exportLabel')} />
        <div class="field__foot">
          <span class="field__hint">{t('settings.exportHint')}</span>
          <Button onPress={() => void copy()}>{t('settings.copy')}</Button>
        </div>
      </section>
      <section class="field field--block">
        <h3 class="field__label">{t('settings.importLabel')}</h3>
        <textarea
          class="field__area scroll"
          value={incoming}
          rows={3}
          spellcheck={false}
          placeholder={t('settings.importPlaceholder')}
          aria-label={t('settings.importLabel')}
          onInput={(ev) => setIncoming((ev.currentTarget as HTMLTextAreaElement).value)}
        />
        <div class="field__foot">
          <span class="field__hint" />
          <Button onPress={bringIn} disabled={!incoming.trim()}>
            {t('settings.importGo')}
          </Button>
        </div>
      </section>
      <section class="set__danger">
        <div>
          <h3 class="field__label">{t('settings.reset')}</h3>
          <span class="field__hint">{t('settings.resetHint')}</span>
        </div>
        {undo && (
          <Button variant="quiet" onPress={bringBack}>
            {t('settings.undo')}
          </Button>
        )}
        <Button onPress={() => void wipe()}>{t('settings.resetYes')}</Button>
      </section>
    </div>
  );
}

const PAGES: Record<SettingsGroup, () => JSX.Element> = { sound: Sound, screen: Screen, keys: Keys, name: Name, save: Save };

/**
 * 설정: 한 번에 한 갈래만 편다. 바꾸는 즉시 적용되고 저장된다 — 확인 단추가 없다.
 * groups 로 보일 갈래를 고른다(판 안의 멈춤 창은 굴을 지우는 '저장'을 빼고 편다).
 */
export function Settings({ groups = GROUPS }: { groups?: readonly SettingsGroup[] } = {}) {
  const list = groups.length > 0 ? groups : GROUPS;
  const group = list.includes(settingsGroup.value) ? settingsGroup.value : list[0]!;
  const Page = PAGES[group];
  return (
    <div class={`set set--${group}`}>
      <TextTabs
        items={list.map((id) => ({ id, label: t(`settings.group.${id}` as UiKey) }))}
        value={group}
        onChange={(id) => (settingsGroup.value = id)}
        label={t('hub.tab.settings')}
        class="set__tabs"
      />
      <div class="set__page" key={group}>
        <Page />
      </div>
    </div>
  );
}
