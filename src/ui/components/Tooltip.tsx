/**
 * 풍선 — DESIGN 5장의 두 단을 그대로 지킨다.
 *  1단: 올리고 120ms 뒤 → 이름 + 한 줄. 그게 전부다.
 *  2단: "더 보기"를 누르고 있는 동안 → 자세한 줄 최대 3줄이 아래에 붙는다.
 * 가리키는 것을 덮지 않고, 폭은 280px 을 넘지 않으며, 화면에 하나만 있다(TooltipLayer).
 */
import { signal } from '@preact/signals';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { detailHeld, detailKey, noteHover, pointerMoved, setTouchDetail } from '../detail';
import { TIP_DELAY_MS, clampDetail, placeTip } from '../logic/tip';
import type { TipPlace } from '../logic/tip';
import { inputMode } from '../nav';
import { KeyCap } from './KeyCap';
import { Rich } from './Rich';
import { SuitBadge } from './SuitMark';
import type { MarkKind } from './SuitMark';

export interface TipContent {
  name: string;
  /** 한 줄(≤ 34자) */
  desc?: string;
  /** 더 보기에서만 보이는 줄들. 세 줄까지만 쓴다 */
  detail?: readonly string[];
  /** 기운 표: 이름 옆에 기운의 꼴과 이름이 붙는다(색만으로 기운이 갈리지 않게) */
  mark?: MarkKind;
  /** 이름 옆의 짧은 꼬리표 (「불 · 열끗」). mark 가 있으면 표 뒤에 */
  tag?: string;
}

interface Active {
  anchor: Element;
  content: TipContent;
}

const active = signal<Active | null>(null);
let timer = 0;
let pendingAnchor: Element | null = null;
/** 터치 길게 누르기 타이머. 손가락은 한 번에 한 곳만 누른다고 본다 */
let pressTimer = 0;

const LONG_PRESS_MS = 420;
/** 길게 눌러 풍선을 띄운 요소 (손을 떼면 비운다) */
let longShown: Element | null = null;
/** 마우스로 누른 요소: 떠날 때까지 풍선을 다시 띄우지 않는다 (누른 결과가 보여야 한다) */
let pressedAnchor: Element | null = null;

/** 그 요소 안에서 곧 날 누름 하나를 삼킨다 (길게 누른 뒤 손을 뗄 때의 click) */
function swallowClick(el: Element): void {
  const stop = (ev: MouseEvent): void => {
    if (ev.target instanceof Node && el.contains(ev.target)) {
      ev.preventDefault();
      ev.stopPropagation();
    }
    done();
  };
  const done = (): void => {
    window.removeEventListener('click', stop, true);
    window.clearTimeout(limit);
  };
  window.addEventListener('click', stop, true);
  const limit = window.setTimeout(done, 400);
}

function show(anchor: Element, content: TipContent, delay = TIP_DELAY_MS): void {
  window.clearTimeout(timer);
  pendingAnchor = anchor;
  timer = window.setTimeout(() => {
    if (pendingAnchor === anchor && anchor.isConnected) active.value = { anchor, content };
  }, delay);
}

function hide(anchor?: Element): void {
  if (anchor && pendingAnchor !== anchor && active.value?.anchor !== anchor) return;
  window.clearTimeout(timer);
  pendingAnchor = null;
  active.value = null;
}

/** 화면이 바뀔 때처럼 풍선을 바로 치워야 할 때 */
export function hideTip(): void {
  hide();
  setTouchDetail(false);
}

type TipHandlers = {
  onPointerMove?: (ev: PointerEvent) => void;
  onPointerLeave?: (ev: PointerEvent) => void;
  onPointerDown?: (ev: PointerEvent) => void;
  onPointerUp?: (ev: PointerEvent) => void;
  onPointerCancel?: (ev: PointerEvent) => void;
  onFocus?: (ev: FocusEvent) => void;
  onBlur?: (ev: FocusEvent) => void;
  onContextMenu?: (ev: Event) => void;
};

/**
 * 풍선을 달 요소에 펼쳐 넣는다: <button {...tipProps({ name, desc })}>
 * 마우스는 올리면, 키보드·패드는 초점이 가면, 터치는 길게 누르면(자세한 줄까지) 뜬다.
 * 마우스는 손이 움직여 올라왔을 때만 뜬다: 덧판이 가만히 있는 마우스 밑에 깔리면 움직일 때까지 기다린다.
 */
export function tipProps(content: TipContent | null | undefined): TipHandlers {
  if (!content || !content.name) return {};
  const endPress = (ev: PointerEvent): void => {
    window.clearTimeout(pressTimer);
    pressTimer = 0;
    if (ev.pointerType === 'touch') {
      const el = ev.currentTarget as Element;
      setTouchDetail(false);
      hide(el);
      // 길게 눌러 풍선만 본 것이면 손을 뗄 때 나는 누름은 삼킨다 (고른 것으로 치지 않는다)
      if (ev.type === 'pointerup' && longShown === el) swallowClick(el);
    }
    longShown = null;
  };
  return {
    onPointerMove(ev) {
      if (!pointerMoved(ev)) return;
      const el = ev.currentTarget as Element;
      noteHover(el, true);
      // 이미 띄웠거나 띄우려는 중이면 그대로 둔다 (움직일 때마다 120ms 를 다시 세지 않는다)
      if (pressedAnchor === el || pendingAnchor === el || active.peek()?.anchor === el) return;
      show(el, content);
    },
    onPointerLeave(ev) {
      window.clearTimeout(pressTimer);
      if (pressedAnchor === ev.currentTarget) pressedAnchor = null;
      noteHover(ev.currentTarget as Element, false);
      hide(ev.currentTarget as Element);
    },
    onPointerDown(ev) {
      const el = ev.currentTarget as Element;
      if (ev.pointerType !== 'touch') {
        // 누르면 풍선은 물러난다(누른 결과가 보여야 한다)
        pressedAnchor = el;
        hide(el);
        return;
      }
      window.clearTimeout(pressTimer);
      longShown = null;
      pressTimer = window.setTimeout(() => {
        longShown = el;
        setTouchDetail(true);
        show(el, content, 0);
      }, LONG_PRESS_MS);
    },
    onPointerUp: endPress,
    onPointerCancel: endPress,
    onFocus(ev) {
      const el = ev.currentTarget as Element;
      // 패드로 옮긴 초점은 브라우저가 :focus-visible 로 치지 않을 때가 있다(마지막 누름이 마우스였으면)
      if (el.matches(':focus-visible') || inputMode.peek() === 'keys') show(el, content);
    },
    onBlur(ev) {
      hide(ev.currentTarget as Element);
    },
    onContextMenu(ev) {
      // 터치에서 길게 누를 때 뜨는 기기 메뉴를 막는다
      if (pressTimer) ev.preventDefault();
    },
  };
}

/** 화면에 하나뿐인 풍선. App 이 한 번 깔아 둔다. */
export function TooltipLayer() {
  const cur = active.value;
  const more = detailHeld.value;
  const ref = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<TipPlace | null>(null);

  const detail = cur ? clampDetail(cur.content.detail) : [];
  const open = more && detail.length > 0;

  useLayoutEffect(() => {
    const el = ref.current;
    if (!cur || !el) {
      setPlace(null);
      return;
    }
    const update = (): void => {
      if (!cur.anchor.isConnected) {
        hide();
        return;
      }
      const a = cur.anchor.getBoundingClientRect();
      const size = { w: el.offsetWidth, h: el.offsetHeight };
      const gap = Math.max(8, parseFloat(getComputedStyle(document.documentElement).fontSize) * 0.5);
      setPlace(placeTip({ x: a.left, y: a.top, w: a.width, h: a.height }, size, { w: window.innerWidth, h: window.innerHeight }, gap));
    };
    update();
    const away = (): void => hide();
    window.addEventListener('scroll', away, true);
    window.addEventListener('resize', away);
    window.addEventListener('wheel', away, { passive: true });
    return () => {
      window.removeEventListener('scroll', away, true);
      window.removeEventListener('resize', away);
      window.removeEventListener('wheel', away);
    };
  }, [cur, open]);

  if (!cur) return null;
  const { content } = cur;
  return (
    <div
      ref={ref}
      class={`tip ${place ? `tip--${place.side} is-placed` : ''} ${open ? 'is-open' : ''}`}
      role="tooltip"
      style={place ? { left: `${place.x}px`, top: `${place.y}px` } : { left: '0px', top: '0px', visibility: 'hidden' }}
    >
      <div class="tip__head">
        <span class="tip__title">
          <strong class="tip__name">{content.name}</strong>
          {(content.mark || content.tag) && (
            <span class="tip__tag">
              {content.mark && <SuitBadge kind={content.mark} class="tip__mark" />}
              {content.tag}
            </span>
          )}
        </span>
        {detail.length > 0 && detailKey.value && <KeyCap code={detailKey.value} size="sm" class={`tip__key ${open ? 'is-held' : ''}`} />}
      </div>
      {content.desc && (
        <p class="tip__desc">
          <Rich text={content.desc} />
        </p>
      )}
      {open && (
        <ul class="tip__detail">
          {detail.map((line, i) => (
            <li key={i}>
              <Rich text={line} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
