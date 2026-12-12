/**
 * 이야기 토막. 밤 위에 종이 한 장이 놓이고, 줄이 하나씩 먹으로 떠오른다.
 *  - 언제 들은 말인지(첫 밤 · 초경에 들어서며 · 첫 새벽 …)가 판심에 세로로 선다. 토막에는 제목이 없다.
 *  - 줄은 저절로 하나씩 보이고, 아무 키나 누르기로 다음 줄을 당긴다. 다 보이면 같은 누름으로 덮는다.
 *  - 판 중의 이야기('run')도, 판이 끝난 뒤 결과 위의 이야기('end')도 같은 모양이다.
 * 조작: 아무 키 · 누르기 · Enter(다음 단추) · Esc 건너뛴다 · 패드 A 다음, B 건너뛴다.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { session } from '@/game/session';
import { paused, story } from '@/game/state';
import { t } from '@/i18n/ko';
import { Button, Paper, VTitle, dialogOpen } from '../../../components';
import { pushBack } from '../../../nav';
import { uiSound } from '../../../sound';
import { ORDER, defineOverlay } from '../overlay';
import { advanceKey, calm, lines, taleName, useArmed, useFirstFocus } from './night/parts';
import './Story.css';

/** 다음 줄이 저절로 떠오르기까지 */
const LINE_MS = 1100;

function StoryOverlay() {
  const s = story.value!;
  const all = lines(s.lines);
  const [shown, setShown] = useState(1);
  const root = useRef<HTMLElement>(null);
  const armed = useArmed();
  const done = shown >= all.length;

  // 다른 토막이 오면 처음부터
  useEffect(() => setShown(1), [s.id]);

  // 줄은 저절로 하나씩 (멈춤 창이 떠 있으면 기다린다)
  useEffect(() => {
    if (done) return;
    const id = window.setTimeout(() => {
      if (!paused.peek()) setShown((n) => Math.min(all.length, n + 1));
    }, LINE_MS);
    return () => window.clearTimeout(id);
  }, [shown, done, s.id, all.length]);

  const close = (): void => {
    uiSound('page');
    session.ackStory();
  };
  const advance = (): void => {
    if (!armed.current) return;
    if (done) close();
    else setShown((n) => Math.min(all.length, n + 1));
  };
  const skip = (): void => {
    if (!armed.current) return;
    close();
  };

  useFirstFocus(root, s.id);
  useEffect(() => pushBack(skip), [s.id]);

  // 아무 키나: 다음 줄 / 덮기
  useEffect(() => {
    const onKey = (ev: KeyboardEvent): void => {
      if (paused.peek() || dialogOpen()) return;
      if (!advanceKey(ev)) return;
      ev.preventDefault();
      advance();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <section
      class={`rstory rstory--${s.at} ${calm() ? 'is-calm' : ''}`}
      data-surface="night"
      data-nav-scope="modal"
      ref={root}
      aria-label={taleName(s.id)}
      onClick={(ev) => {
        // 단추가 아닌 곳을 누르면 다음 줄
        if (!(ev.target as Element).closest('button')) advance();
      }}
    >
      <Paper class="rstory__sheet" tone="lit" seed={s.id.length * 7 + 3} lift={3} rough={1.6} step={30}>
        <div class="rstory__frame">
          <div class="rstory__body">
            <ol class="rstory__lines" aria-live="polite">
              {all.map((line, i) => (
                <li key={`${s.id}:${i}`} class={i < shown ? 'is-shown' : ''} aria-hidden={i < shown ? undefined : 'true'}>
                  {line}
                </li>
              ))}
            </ol>
            <footer class="rstory__foot">
              <span class="rstory__count num" aria-hidden="true">
                {shown} / {all.length}
              </span>
              <Button variant="quiet" onPress={skip} class="rstory__skip">
                {t('night.story.skip')}
              </Button>
              <Button onPress={advance} autoFocus class="rstory__next">
                {done ? t('night.story.close') : t('night.story.next')}
              </Button>
            </footer>
          </div>
          <aside class="rstory__spine">
            <VTitle text={taleName(s.id)} size="md" level={2} />
          </aside>
        </div>
      </Paper>
    </section>
  );
}

defineOverlay({
  id: 'story',
  order: ORDER.story,
  when: () => story.value !== null,
  Component: StoryOverlay,
});
