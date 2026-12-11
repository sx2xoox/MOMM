/**
 * 판 안의 화면 틀. screen 이 'run' 일 때 화면 틀(app.tsx) 안에 놓인다.
 *
 * 덧판은 overlays/ 에 파일 하나씩 둔다(overlay.ts 의 defineOverlay). 여기서는 그것들을 모아
 * when() 이 참인 것만 order 순서로 깔고, 덧판마다 울타리를 쳐서 하나가 던져도 판 전체가 얼지 않게 한다.
 * 맨 위에는 고장 쪽지가 늘 준비돼 있다(틱·그림·덧판·고르기가 던졌을 때).
 *
 * Esc(패드 B)를 눌렀는데 위에서 받아 주는 덧판이 없으면 멈춤 창을 열고 닫는다.
 */
import { Component } from 'preact';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { closeRun, currentSession, session } from '@/game/session';
import { crash } from '@/game/state';
import { t } from '@/i18n/ko';
import { Button, Paper } from '../../components';
import { focusFirst, pushBack } from '../../nav';
import { onOverlaysChange, overlays } from './overlay';
import './run.css';

// 덧판 파일을 전부 읽는다 (읽히면서 defineOverlay 로 스스로 등록한다)
import.meta.glob('./overlays/*.tsx', { eager: true });

/** 덧판 하나를 감싸는 울타리: 그리다 던지면 그 덧판만 내리고 고장 쪽지를 띄운다 */
class Fence extends Component<{ id: string; children: ComponentChildren }, { failed: boolean }> {
  override state = { failed: false };

  static override getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(err: unknown): void {
    const s = currentSession();
    if (s) s.fail(err, `overlay:${this.props.id}`);
    else console.error(`[overlay] ${this.props.id} threw while rendering`, err);
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** 고장 쪽지: 무엇이 멈췄는지 한 줄, 저장은 남아 있다는 한 줄, 굴로 돌아가는 단추 하나 */
function CrashNote() {
  const info = crash.value;
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!info) return;
    focusFirst(ref.current);
    return pushBack(() => closeRun('hub'));
  }, [info]);
  if (!info) return null;
  return (
    <div class="dialog run-crash" data-nav-scope="modal" ref={ref}>
      <Paper class="dialog__sheet" tone="lit" lift={3} seed={11} step={14} role="alertdialog" aria-label={t('core.crash.title')}>
        <h2 class="dialog__title">{t('core.crash.title')}</h2>
        <p class="dialog__body run-crash__what">{info.message}</p>
        <p class="dialog__body">{t('core.crash.body')}</p>
        <div class="dialog__actions">
          <Button onPress={() => closeRun('hub')} autoFocus>
            {t('core.crash.home')}
          </Button>
        </div>
      </Paper>
    </div>
  );
}

export function RunOverlays() {
  // 개발 중에 덧판 파일을 다시 불러오면 목록이 바뀐다
  const [, bump] = useState(0);
  useEffect(() => onOverlaysChange(() => bump((n) => n + 1)), []);

  // 받아 주는 덧판이 없을 때의 Esc: 멈춤 창을 열고 닫는다 (가장 먼저 쌓여 맨 아래에 깔린다)
  useEffect(() => pushBack(() => session.togglePause()), []);

  const crashed = crash.value !== null;
  return (
    <div class="run-layer">
      {!crashed &&
        overlays()
          .filter((o) => safeWhen(o.id, o.when))
          .map((o) => (
            <Fence key={o.id} id={o.id}>
              <o.Component />
            </Fence>
          ))}
      <CrashNote />
    </div>
  );
}

/** when() 이 던지면 그 덧판은 내리고 고장으로 친다 */
function safeWhen(id: string, when: () => boolean): boolean {
  try {
    return when();
  } catch (err) {
    queueMicrotask(() => {
      const s = currentSession();
      if (s) s.fail(err, `overlay:${id}`);
    });
    return false;
  }
}
