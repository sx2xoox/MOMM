import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { screen } from '@/game/bridge';
import { t } from '@/i18n/ko';
import type { UiKey } from '@/i18n/ko';
import { Achievements, Characters, MetaUpgrades } from '@/sim/registry';
import { Button, Glyph, Meter, Paper, Tabs, VTitle, tipProps } from '../components';
import { accountTip } from '../accountTip';
import { comma } from '../logic/codex';
import { meta } from '../meta';
import { pushBack } from '../nav';
import { HUB_TABS, hubTab, settingsGroup } from '../state';
import type { HubTab } from '../state';
import { Lobby } from './Lobby';
import { Codex } from './hub/Codex';
import { Depart } from './hub/Depart';
import { Feats } from './hub/Feats';
import { Home } from './hub/Home';
import { Settings } from './hub/Settings';

/** 굴에 남는 것 세 가지: 밤눈, 깃털, 황금알. 장부 머리에 늘 적혀 있다. */
function Purse() {
  const save = meta.save.value;
  const info = meta.accountInfo();
  const level = info.level;
  // 밤눈은 판마다 조금씩 차오른다: 막대로 보이고, 풍선에 다음 단계가 주는 것과(1단) 지금까지 는 것(더 보기)을 적는다
  const tip = accountTip();
  return (
    <ul class="purse">
      <li tabIndex={0} {...tipProps(tip)}>
        <Glyph name="eye" />
        <span class="purse__k">{t('res.account')}</span>
        <b class="num">{level}</b>
        <Meter value={info.into} max={info.need} size="sm" label={t('home.accountNext')} class="purse__bar" />
      </li>
      <li tabIndex={0} {...tipProps({ name: t('res.feathers'), desc: t('res.feathersTip') })}>
        <Glyph name="feather" />
        <span class="purse__k">{t('res.feathers')}</span>
        <b class="num">{comma(save.feathers)}</b>
      </li>
      <li tabIndex={0} {...tipProps({ name: t('res.eggs'), desc: t('res.eggsTip') })}>
        <Glyph name="egg" />
        <span class="purse__k">{t('res.eggs')}</span>
        <b class="num">{comma(save.eggs)}</b>
      </li>
    </ul>
  );
}

const PAGES: Record<HubTab, () => JSX.Element | null> = {
  depart: Depart,
  home: Home,
  codex: Codex,
  feats: Feats,
  settings: Settings,
  lobby: Lobby,
};

/** 새 소식이 어느 장에 속하는가 */
function freshTabs(fresh: readonly string[]): Set<HubTab> {
  const out = new Set<HubTab>();
  for (const id of fresh) {
    if (Achievements.has(id)) out.add('feats');
    else if (Characters.has(id)) out.add('depart');
    else out.add('codex');
  }
  return out;
}

/**
 * 굴. 옛 책의 한 장처럼: 광곽(틀) 안에 본문이 위의 굵은 줄에서 내려 걸리고,
 * 오른쪽 판심에 제목이 세로로 서고, 책 옆으로 색인표가 삐져나온다.
 */
/** 살림 장은 들일 살림이 하나라도 있어야 편다 (빈 장부를 펴 두지 않는다) */
function hubTabs(): readonly HubTab[] {
  return MetaUpgrades.all().length > 0 ? HUB_TABS : HUB_TABS.filter((id) => id !== 'home');
}

export function Hub() {
  const tabs = hubTabs();
  const tab = tabs.includes(hubTab.value) ? hubTab.value : 'depart';
  const fresh = freshTabs(meta.save.value.fresh);
  const Page = PAGES[tab];

  useEffect(
    () =>
      pushBack(() => {
        screen.value = 'title';
      }),
    [],
  );

  const items = tabs.map((id) => ({ id, label: t(`hub.tab.${id}` as UiKey), fresh: fresh.has(id) && id !== tab }));

  return (
    <section class={`hub hub--${tab}`} data-surface="paper">
      <div class="hub__desk">
        <Paper class="hub__sheet" seed={3} lift={3} rough={1.8} step={44}>
          <div class="hub__frame">
            <header class="hub__bar">
              <Purse />
              {/* 저장소가 막힌 곳: 다시 열면 다 잊는다는 것을 굴에 들 때마다 보이게 한다. 누르면 내보내기로 간다 */}
              {!meta.persistent && (
                <Button
                  variant="quiet"
                  class="hub__volatile"
                  onPress={() => {
                    settingsGroup.value = 'save';
                    hubTab.value = 'settings';
                  }}
                  tip={{ name: t('hub.volatile'), desc: t('settings.volatile') }}
                >
                  {t('hub.volatile')}
                </Button>
              )}
              <Button variant="quiet" onPress={() => (screen.value = 'title')}>
                {t('hub.back')}
              </Button>
            </header>
            <div class="hub__body">
              <main class="hub__page" key={tab}>
                <Page />
              </main>
              <aside class="hub__spine">
                {tab === 'depart' ? (
                  // 출발 장은 색인표와 인장이 이미 "출발"이라 판심에는 물음을 세운다
                  <VTitle text={t('hub.question')} size="md" />
                ) : (
                  <VTitle text={t(`hub.tab.${tab}` as UiKey)} sub={t(`hub.sub.${tab}` as UiKey)} size={tab === 'lobby' ? 'md' : 'lg'} />
                )}
              </aside>
            </div>
          </div>
        </Paper>
        <Tabs items={items} value={tab} onChange={(id) => (hubTab.value = id)} label={t('hub.name')} class="hub__tabs" />
      </div>
    </section>
  );
}
