/**
 * 화면 틀의 뿌리. bridge 의 screen 신호를 보고 화면 하나를 고른다.
 * 풍선·대화상자·쪽지·초점 꺾쇠는 여기 한 번씩만 깔린다.
 */
import { effect } from '@preact/signals';
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { screen } from '@/game/bridge';
import { onLangChange, setLang } from '@/i18n';
import { DialogHost, FocusBracket, ToastHost, TooltipLayer, dialogOpen, hideTip } from './components';
import { installDetailKey } from './detail';
import { meta } from './meta';
import { installNav } from './nav';
import { installScrollCues } from './scrollCue';
import { Boot } from './screens/Boot';
import { Hub } from './screens/Hub';
import { Title } from './screens/Title';
import { RunOverlays } from './screens/run';
import { setUiScale } from './theme';

export interface UiDeps {
  /** 처음으로 누르거나 키를 쳤을 때 한 번 (소리 잠금 풀기) */
  onFirstGesture?: () => void;
}

/** 먹선 가장자리를 조금 거칠게 만드는 필터. `.ink-rough` 가 쓴다. */
function InkFilter() {
  return (
    <svg class="sr-only" aria-hidden="true" focusable="false">
      <filter id="ink-rough" x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="7" result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="2.6" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  );
}

function App() {
  const s = screen.value;
  // 말을 바꾸면 화면 전체를 새로 그린다
  const [lang, setLangKey] = useState(0);
  useEffect(() => onLangChange(() => setLangKey((n) => n + 1)), []);
  useEffect(() => hideTip(), [s]);

  return (
    <div class="app" key={lang} data-screen={s}>
      <InkFilter />
      <div class="app__screens" inert={dialogOpen()}>
        {s === 'boot' && <Boot />}
        {s === 'title' && <Title />}
        {s === 'hub' && <Hub />}
        {s === 'run' && <RunOverlays />}
      </div>
      <ToastHost />
      <DialogHost />
      <TooltipLayer />
      <FocusBracket />
    </div>
  );
}

/**
 * 화면 틀을 root 에 붙인다. 돌려받은 함수를 부르면 뗀다.
 * 부르기 전에 applyTheme() 으로 색과 종이결을 적어 둔다.
 */
export function mountUi(root: HTMLElement, deps: UiDeps = {}): () => void {
  const offNav = installNav(root);
  const offDetail = installDetailKey();
  const offCues = installScrollCues(root);

  // 설정이 바뀌면 글씨 크기와 말이 따라 바뀐다
  const offSettings = effect(() => {
    const st = meta.save.value.settings;
    setUiScale(st.uiScale);
    setLang(st.lang);
  });

  let first = deps.onFirstGesture ?? null;
  const gesture = (): void => {
    first?.();
    first = null;
    window.removeEventListener('pointerdown', gesture, true);
    window.removeEventListener('keydown', gesture, true);
  };
  window.addEventListener('pointerdown', gesture, true);
  window.addEventListener('keydown', gesture, true);

  // 놀이 화면에서 브라우저의 오른쪽 누름 메뉴는 쓸 일이 없다(글 칸은 빼고)
  const noMenu = (ev: Event): void => {
    const el = ev.target;
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return;
    ev.preventDefault();
  };
  root.addEventListener('contextmenu', noMenu);

  render(<App />, root);
  return () => {
    render(null, root);
    offNav();
    offDetail();
    offCues();
    offSettings();
    root.removeEventListener('contextmenu', noMenu);
    window.removeEventListener('pointerdown', gesture, true);
    window.removeEventListener('keydown', gesture, true);
  };
}
