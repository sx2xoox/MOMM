/**
 * 대화상자. 브라우저의 alert/confirm 은 쓰지 않는다(없는 곳에서도 돌아야 한다).
 * askConfirm() 이 물음을 띄우고 답을 약속(Promise)으로 돌려준다. 화면에는 DialogHost 하나만 둔다.
 */
import { signal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { t } from '@/i18n/ko';
import { focusFirst, pushBack } from '../nav';
import { uiSound } from '../sound';
import { Button } from './Button';
import { Paper } from './Paper';
import { Seal } from './Seal';
import { hideTip } from './Tooltip';

export interface ConfirmOptions {
  title: string;
  /** 한두 줄. 길게 쓰지 않는다 */
  body?: string;
  /** 인장에 새길 말(1~4자 권장. 길면 글 단추가 된다) */
  confirm: string;
  cancel?: string;
}

interface Open extends ConfirmOptions {
  resolve: (ok: boolean) => void;
}

const current = signal<Open | null>(null);

/** 지금 대화상자가 떠 있는가 (뒤 화면을 멈춰 두는 데 쓴다) */
export const dialogOpen = (): boolean => current.value !== null;

export function askConfirm(opts: ConfirmOptions): Promise<boolean> {
  current.value?.resolve(false);
  hideTip();
  return new Promise((resolve) => {
    current.value = { ...opts, resolve };
  });
}

function close(ok: boolean): void {
  const d = current.value;
  if (!d) return;
  current.value = null;
  d.resolve(ok);
}

export function DialogHost() {
  const d = current.value;
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!d) return;
    const before = document.activeElement as HTMLElement | null;
    uiSound('page');
    focusFirst(ref.current);
    const pop = pushBack(() => close(false));
    return () => {
      pop();
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, [d]);

  if (!d) return null;
  const sealable = [...d.confirm].length <= 4;
  return (
    <div class="dialog" data-nav-scope="modal" ref={ref} onPointerDown={(ev) => ev.target === ev.currentTarget && close(false)}>
      <Paper class="dialog__sheet" tone="lit" lift={3} seed={7} step={14} role="alertdialog" aria-label={d.title}>
        <h2 class="dialog__title">{d.title}</h2>
        {d.body && <p class="dialog__body">{d.body}</p>}
        <div class="dialog__actions">
          <Button onPress={() => close(false)} autoFocus>
            {d.cancel ?? t('common.cancel')}
          </Button>
          {sealable ? <Seal label={d.confirm} size="md" onPress={() => close(true)} /> : <Button onPress={() => close(true)}>{d.confirm}</Button>}
        </div>
      </Paper>
    </div>
  );
}
