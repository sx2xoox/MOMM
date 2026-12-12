/**
 * 우두머리 등장. 싸움이 멈춘 동안 오른쪽에 긴 종이 띠 하나가 내려온다.
 *  - 위에 작게 칭호, 가운데에 이름이 크게 세로로, 그 왼쪽에 들어서는 말 두 줄이 세로로.
 *  - 아래의 가는 먹줄이 줄어들며 남은 때를 보인다(1.8초). 다 줄면 저절로 닫힌다.
 * 조작: 아무 키 · 아무 데나 누르기 · Esc · 패드 A/B 로 넘긴다. 멈춤 키는 멈춤 창을 연다.
 */
import { useEffect, useRef } from 'preact/hooks';
import { session } from '@/game/session';
import { bossIntro, paused } from '@/game/state';
import { tx } from '@/i18n';
import { t } from '@/i18n/ko';
import { Paper, Upright, VLine, dialogOpen } from '../../../components';
import { pushBack } from '../../../nav';
import { ORDER, defineOverlay } from '../overlay';
import { isAnyKey } from './night/logic';
import { calm, lines, useArmed, useFirstFocus } from './night/parts';
import './BossIntro.css';

function BossIntroOverlay() {
  const b = bossIntro.value!;
  const root = useRef<HTMLElement>(null);
  const armed = useArmed();
  const name = tx(b.name);
  const title = tx(b.title);
  const said = lines(b.lines).slice(0, 2);

  const skip = (): void => {
    if (!armed.current) return;
    session.skipBossIntro();
  };

  useFirstFocus(root, b.bossId);
  useEffect(() => pushBack(skip), [b.bossId]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent): void => {
      if (paused.peek() || dialogOpen()) return;
      // 화살표·WASD 도 넘긴다(길잡이가 먼저 써도). 단추 위의 Enter 는 단추가 넘긴다
      const k = { key: ev.key, repeat: ev.repeat, altKey: ev.altKey, ctrlKey: ev.ctrlKey, metaKey: ev.metaKey, defaultPrevented: false };
      if (!isAnyKey(k, false)) return;
      skip();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <section
      class={`rboss ${calm() ? 'is-calm' : ''} ${paused.value ? 'is-held' : ''}`}
      ref={root}
      data-nav-scope="modal"
      aria-label={`${title} ${name}`}
      onPointerDown={(ev) => {
        if (ev.button === 0) skip();
      }}
    >
      <Paper class="rboss__sheet" tone="lit" lift={3} seed={b.bossId.length * 11 + 5} rough={1.6} step={22}>
        <button type="button" class="rboss__strip" data-nav-default="" onClick={skip} aria-label={`${title} ${name}. ${said.join(' ')}`}>
          <span class="rboss__title">{title}</span>
          <span class="rboss__body">
            <span class="rboss__name ink-rough">
              <Upright text={name} />
            </span>
            {said.length > 0 && (
              <span class="rboss__lines">
                {said.map((l, i) => (
                  <span key={i} class="rboss__line">
                    <VLine text={l} />
                  </span>
                ))}
              </span>
            )}
          </span>
          <span class="rboss__foot">
            <span class="rboss__time" style={{ animationDuration: `${b.seconds}s` }} aria-hidden="true" />
            <span class="rboss__hint">{t('night.boss.skip')}</span>
          </span>
        </button>
      </Paper>
    </section>
  );
}

defineOverlay({
  id: 'bossintro',
  order: ORDER.bossIntro,
  when: () => bossIntro.value !== null,
  Component: BossIntroOverlay,
});
