/**
 * 멈춤 창. 판이 멈춘 동안 종이 한 장이 덮인다.
 *  - 오른쪽 판심에 "멈춤"과 한 줄. 장부에 지금 선 곳 · 흐른 시간 · 잡은 닭 · 체력 · 엽전.
 *  - 지금 쥔 것(연장 · 재주 · 패 · 족보, 사건이 남긴 것)을 칸으로. 칸마다 이름과 한 줄, 더 보기에 자세히.
 *  - 계속(인장) · 설정(굴의 설정을 이 장 안에 편다) · 밤을 접는다(한 번 묻고 결과로).
 * 조작: Esc · P · 패드 Start/B 로 닫는다(설정을 펴 두었으면 설정만 접는다). 화살표·패드로 옮기고 Enter·A.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { currentSession, session } from '@/game/session';
import { hudTick, paused } from '@/game/state';
import { t } from '@/i18n/ko';
import { Button, Meter, Paper, VTitle, askConfirm, tipProps } from '../../../components';
import { giveUpKeepsWin } from '../../../logic/giveUp';
import { pushBack } from '../../../nav';
import { uiSound } from '../../../sound';
import { Settings } from '../../hub/Settings';
import { ORDER, defineOverlay } from '../overlay';
import { clock } from './night/logic';
import { BuildStrip, actName, calm, useFirstFocus } from './night/parts';
import './Pause.css';

/** 판 안에서 펴는 설정 갈래. 이름과 저장(굴 지우기·옮기기)은 굴에서만 */
const RUN_SETTINGS = ['sound', 'screen', 'keys'] as const;

function Ledger() {
  const hud = hudTick.value;
  if (!hud) return null;
  return (
    <dl class="rpause__ledger">
      <div>
        <dt>{t('night.pause.where')}</dt>
        <dd>
          <b>{actName(hud.act)}</b>
          <small>{t('night.map.steps', { n: hud.steps })}</small>
        </dd>
      </div>
      <div>
        <dt>{t('night.pause.time')}</dt>
        <dd class="num">{clock(hud.time)}</dd>
      </div>
      <div>
        <dt>{t('night.pause.kills')}</dt>
        <dd class="num">{hud.kills}</dd>
      </div>
      <div tabIndex={0} {...tipProps({ name: t('night.pause.hp'), desc: t('night.pause.hpTip') })}>
        <dt>{t('night.pause.hp')}</dt>
        <dd class="num">
          {/* 싸움 화면 HUD 와 같은 꼴: 94/100 (사이를 띄우지 않는다) */}
          <span>
            {hud.hp}
            <small>/{hud.maxHp}</small>
          </span>
          <Meter value={hud.hp} max={hud.maxHp} size="sm" label={t('night.pause.hp')} class="rpause__hp" />
        </dd>
      </div>
      <div tabIndex={0} {...tipProps({ name: t('gloss.coin.word'), desc: t('gloss.coin.line') })}>
        <dt>{t('night.pause.coins')}</dt>
        <dd class="num">{hud.coins}</dd>
      </div>
    </dl>
  );
}

function PauseOverlay() {
  const hud = hudTick.value;
  const root = useRef<HTMLElement>(null);
  const [view, setView] = useState<'main' | 'settings'>('main');

  const resume = (): void => {
    session.resume();
  };
  const openSettings = (): void => {
    setView('settings');
  };
  const cameBack = useRef(false);
  const closeSettings = (): void => {
    cameBack.current = true;
    setView('main');
  };
  const giveUp = async (): Promise<void> => {
    // 어미 길목에서는 밤을 이미 지켰다: 접어도 날이 밝지 않는다
    const run = currentSession()?.run;
    const won = giveUpKeepsWin(run?.config.mode, run?.map.nodes);
    const ok = await askConfirm({
      title: t('night.pause.giveUp'),
      // 길목 하나도 끝내지 않았으면 굴에 남는 것이 없다 (Run.finish 의 idle 과 같은 조건)
      body: t(won ? 'night.pause.giveUpWon' : run !== undefined && run.depth === 0 ? 'night.pause.giveUpIdle' : 'night.pause.giveUpBody'),
      confirm: t('night.pause.giveUpYes'),
      cancel: t('night.pause.stay'),
    });
    if (ok && paused.peek()) session.giveUp();
  };

  // Esc · 패드 B: 설정을 펴 두었으면 설정만 접고, 아니면 판으로 돌아간다
  useEffect(() => pushBack(() => (view === 'settings' ? closeSettings() : resume())), [view]);

  // 창이 바뀌면 첫 자리에 초점 (설정에서 돌아오면 "설정" 단추에)
  useFirstFocus(root, view);
  useEffect(() => {
    if (view !== 'main' || !cameBack.current) return;
    cameBack.current = false;
    const id = requestAnimationFrame(() => root.current?.querySelector<HTMLElement>('.rpause__settings')?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(id);
  }, [view]);

  return (
    <section class={`rpause ${calm() ? 'is-calm' : ''}`} data-nav-scope="modal" ref={root} aria-label={t('night.pause.title')} role="dialog" aria-modal="true">
      <Paper class={`rpause__sheet ${view === 'settings' ? 'rpause__sheet--set' : ''}`} seed={33} lift={3} rough={1.6} step={34}>
        <div class="rpause__frame">
          <div class="rpause__main">
            {view === 'main' ? (
              <>
                <Ledger />
                {hud && (
                  <section class="rpause__build" aria-label={t('night.pause.build')}>
                    <h2 class="rpause__head">{t('night.pause.build')}</h2>
                    <BuildStrip build={hud.build} size="md" notes />
                  </section>
                )}
                <footer class="rpause__acts">
                  <Button variant="primary" onPress={resume} autoFocus sealSize="md">
                    {t('night.pause.resume')}
                  </Button>
                  <Button onPress={openSettings} class="rpause__settings">
                    {t('night.pause.settings')}
                  </Button>
                  <Button
                    variant="quiet"
                    onPress={() => {
                      uiSound('page');
                      void giveUp();
                    }}
                    class="rpause__giveup"
                  >
                    {t('night.pause.giveUp')}
                  </Button>
                </footer>
              </>
            ) : (
              <div class="rpause__set">
                <div class="rpause__setbar">
                  <Button onPress={closeSettings} autoFocus>
                    {t('night.pause.back')}
                  </Button>
                </div>
                <Settings groups={RUN_SETTINGS} />
              </div>
            )}
          </div>
          <aside class="rpause__spine">
            <VTitle text={view === 'main' ? t('night.pause.title') : t('night.pause.settings')} sub={view === 'main' ? t('night.pause.sub') : undefined} size="lg" />
          </aside>
        </div>
      </Paper>
    </section>
  );
}

defineOverlay({
  id: 'pause',
  order: ORDER.pause,
  when: () => paused.value,
  Component: PauseOverlay,
});
