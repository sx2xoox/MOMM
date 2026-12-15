/**
 * 고르기 판(단계 올림·보상·장터·쉼터·사건)이 함께 쓰는 부품.
 *
 *  Board     덧판의 뿌리. 싸움터를 어둡게 덮거나(dim) 밤 바탕을 깐다(night). 화살표·패드는 이 안에 갇힌다
 *  Sheet     종이 한 장. 넓은 화면에서는 오른쪽 판심에 제목이 세로로 서고, 좁은 화면에서는 위에 눕는다
 *  Pick      고를 것 하나 (패 또는 도장 칸 + 이름 + 한 줄). 표식 인장, 숫자 키, 누르고 있을 때의 자세한 줄
 *  Coins     엽전 셈
 *  useDigits 1..9 키 · useReady 깔린 뒤 250ms 동안은 누름을 받지 않는다 · useNarrow 좁은 화면인가
 */
import type { ComponentChildren } from 'preact';
import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { hashString } from '@/core/rng';
import { crash, paused } from '@/game/state';
import { t } from '@/i18n/ko';
import { HwatuCard, IconCanvas, IconTile, KeyCap, Paper, Rich, Seal, VTitle, dialogOpen, hideTip } from '@/ui/components';
import { detailHeld, detailKey, inputDevice, noteHover, pointerMoved, setTouchDetail } from '@/ui/detail';
import { meta } from '@/ui/meta';
import { inputMode } from '@/ui/nav';
import { uiSound } from '@/ui/sound';
import { WaitingFor } from '../../coop/parts';
import { digitIndex } from './options';
import type { OptionView } from './options';
import './table.css';

/** 판이 깔리고 이만큼 지나야 고른 것으로 친다 (싸우다 누르던 손이 잘못 고르지 않게) */
export const READY_MS = 250;

const NARROW = '(max-width: 640px), (max-width: 960px) and (orientation: portrait)';

/** 좁은 화면(세로로 든 전화기 등): 패를 한 줄에 하나씩 눕혀 놓는다 */
export function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() => typeof matchMedia === 'function' && matchMedia(NARROW).matches);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const mq = matchMedia(NARROW);
    const on = (): void => setNarrow(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}

/** key 가 바뀔 때마다(새 판, 다시 뽑기) 다시 잰다. 돌려받은 함수가 true 면 받아도 된다 */
export function useReady(key: unknown): () => boolean {
  const at = useRef(0);
  const last = useRef<unknown>(Symbol('none'));
  if (last.current !== key) {
    last.current = key;
    at.current = typeof performance !== 'undefined' ? performance.now() : 0;
  }
  return () => performance.now() - at.current >= READY_MS;
}

/** 멈춤 창·대화상자·고장 쪽지가 위에 떠 있다 (아래 판은 키를 받지 않는다) */
export function covered(): boolean {
  return paused.peek() || crash.peek() !== null || dialogOpen();
}

/** 1..9 키(숫자 줄·숫자판)를 듣는다. on(0..8) */
export function useDigits(on: (i: number) => void, enabled = true): void {
  const ref = useRef(on);
  ref.current = on;
  useEffect(() => {
    if (!enabled) return;
    const down = (ev: KeyboardEvent): void => {
      if (ev.repeat || ev.altKey || ev.ctrlKey || ev.metaKey || ev.defaultPrevented) return;
      const el = ev.target;
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return;
      const i = digitIndex(ev.code);
      if (i < 0 || covered()) return;
      ev.preventDefault();
      ref.current(i);
    };
    window.addEventListener('keydown', down);
    return () => window.removeEventListener('keydown', down);
  }, [enabled]);
}

/** 번쩍임 줄이기를 켰으면 인장이 찍히는 연출을 뺀다 */
export function useCalm(): boolean {
  return meta.save.value.settings.reduceFlash;
}

/** 덧판이 닫힐 때 떠 있던 풍선을 치운다 (가리키던 것이 사라진다) */
export function useHideTipOnClose(): void {
  useEffect(() => () => hideTip(), []);
}

// ── 뿌리와 종이 ──────────────────────────────────────────────────────────────

interface BoardProps {
  /** dim 멈춘 싸움터 위를 덮는다 · night 싸움터가 없는 길목(장터·쉼터·사건): 밤 바탕을 깐다 */
  tone: 'dim' | 'night';
  label: string;
  class?: string;
  children: ComponentChildren;
}

export function Board({ tone, label, class: cls, children }: BoardProps) {
  useHideTipOnClose();
  return (
    <div class={`tb tb--${tone} ${cls ?? ''}`} data-nav-scope="modal" role="dialog" aria-modal="true" aria-label={label}>
      {children}
      <PickNote />
    </div>
  );
}

interface SheetProps {
  title: string;
  sub?: string;
  /** 종이 가장자리 결의 씨앗 */
  seed?: number;
  class?: string;
  children: ComponentChildren;
}

/** 종이 한 장. 광곽(겹줄 테) 안에 본문, 오른쪽 판심에 세로 제목 */
export function Sheet({ title, sub, seed = 7, class: cls, children }: SheetProps) {
  const narrow = useNarrow();
  return (
    <Paper class={`tb-sheet ${cls ?? ''}`} tone="paper" lift={3} seed={seed} step={34} rough={1.6}>
      <div class="tb-sheet__frame" data-surface="paper">
        {narrow && (
          <header class="tb-sheet__head">
            <h2 class="tb-sheet__title">{title}</h2>
            {sub && <p class="tb-sheet__sub">{sub}</p>}
          </header>
        )}
        <div class="tb-sheet__body">{children}</div>
        {!narrow && (
          <aside class="tb-sheet__spine">
            <VTitle text={title} sub={sub} size="md" level={2} />
          </aside>
        )}
      </div>
    </Paper>
  );
}

// ── 고를 것 하나 ─────────────────────────────────────────────────────────────

/** 패가 아닌 것(재주·연장·덤·장터 일)의 낯: 화투와 같은 크기의 종이 쪽에 도장 칸 하나 */
export function OptionFace({ view, size }: { view: OptionView; size: 'lg' | 'sm' }) {
  if (view.card) return view.blind ? <HwatuCard card={view.card} size={size} faceDown class="tb-blind" /> : <HwatuCard card={view.card} size={size} />;
  if (size === 'sm') {
    return (
      <IconTile
        icon={view.icon}
        size="md"
        label={view.name}
        pips={view.pips ?? undefined}
        band={view.band ?? undefined}
        mark={view.suitMark}
        class={`tb-tile ${view.bright ? 'is-bright' : ''}`}
      />
    );
  }
  return (
    <span class={`tb-slip ${view.bright ? 'is-bright' : ''}`}>
      <span class="tb-slip__face">
        <span class="tb-slip__art">
          <IconTile icon={view.icon} size="lg" label={view.name} pips={view.pips ?? undefined} band={view.band ?? undefined} mark={view.suitMark} class="tb-tile" />
          {view.gives && <span class="tb-slip__gives">{view.gives}</span>}
        </span>
        <span class="tb-slip__text">
          <strong class="tb-slip__name">{view.name}</strong>
          {view.line && <span class="tb-slip__line">{view.line}</span>}
        </span>
      </span>
    </span>
  );
}

/** 누르고 있는 동안 보이는 자세한 줄 (DESIGN 5장의 2단. 고르기 판의 패에는 PickNote 가 띄운다) */
export function DetailNote({ lines, class: cls }: { lines: readonly string[]; class?: string }) {
  return (
    <div class={`tb-note ${cls ?? ''}`} role="note">
      <ul>
        {lines.map((l, i) => (
          <li key={i}>
            <Rich text={l} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** 패의 자세한 쪽지: 지금 "더 보기"가 붙은 패 하나 (Pick 이 적고 Board 의 PickNote 가 띄운다) */
const pickNote = signal<{ anchor: HTMLElement; lines: readonly string[]; mode: 'lg' | 'row' } | null>(null);

/** 화면 가장자리 · 쪽지와 패(종이) 사이 틈 (px). 가장자리는 .tb-note 의 max-width(100vw - 2rem)와 맞춘다 */
const NOTE_EDGE = 16;
const NOTE_GAP = 6;

/**
 * 패의 자세한 쪽지를 펼 자리 (화면 좌표). 쪽지는 자기 패도, 판의 단추(다시 뽑기 · 치우기)도, 다른 패의 이름도 덮지 않는다:
 *  1. 큰 패(lg)는 패 위 (머리에 걸친 표식 인장 위로. 판 머리의 한 줄과 종이 테를 넘어간다)
 *  2. 안 되면(또는 좁은 화면의 줄 패) 종이 아래의 빈 자리 (멈춘 싸움터 위). 좁은 화면에서는 화면 폭 전체
 *  3. 그래도 안 되면 패 바로 아래
 * 종이(Paper)는 가장자리를 잘라 내므로(clip-path) 쪽지는 종이 밖 Board 에 산다.
 */
export function notePlace(
  mode: 'lg' | 'row',
  pick: { left: number; right: number; top: number; bottom: number },
  sheetBottom: number,
  w: number,
  h: number,
  vw: number,
  vh: number,
): { x: number; y: number; w: number } {
  const cx = (pick.left + pick.right) / 2;
  const fitX = (width: number): number => Math.min(Math.max(NOTE_EDGE, cx - width / 2), vw - NOTE_EDGE - width);
  if (mode === 'lg' && pick.top - NOTE_GAP - h >= NOTE_EDGE) return { x: fitX(w), y: pick.top - NOTE_GAP - h, w };
  if (sheetBottom + NOTE_GAP + h <= vh - NOTE_EDGE) {
    if (mode === 'row') return { x: NOTE_EDGE, y: sheetBottom + NOTE_GAP, w: vw - 2 * NOTE_EDGE };
    return { x: fitX(w), y: sheetBottom + NOTE_GAP, w };
  }
  return { x: fitX(w), y: pick.bottom + NOTE_GAP, w };
}

/** Board 안에 하나: 더 보기가 붙은 패의 쪽지를 notePlace 자리에 띄운다 */
function PickNote() {
  const n = pickNote.value;
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!n || !el) return;
    const board = el.parentElement;
    const sheet = n.anchor.closest('.tb-sheet');
    if (!board || !sheet || !n.anchor.isConnected) return;
    // 패 머리에 걸친 표식 인장(새 · 2단)까지 비켜 선다
    const a = n.anchor.getBoundingClientRect();
    const mark = n.anchor.querySelector('.tb-pick__mark');
    const top = Math.min(a.top, mark ? mark.getBoundingClientRect().top : a.top);
    const foot = n.anchor.querySelector('.tb-pick__btn');
    const bottom = foot ? foot.getBoundingClientRect().bottom : a.bottom;
    el.style.width = n.mode === 'row' ? `${window.innerWidth - 2 * NOTE_EDGE}px` : '';
    const at = notePlace(n.mode, { left: a.left, right: a.right, top, bottom }, sheet.getBoundingClientRect().bottom, el.offsetWidth, el.offsetHeight, window.innerWidth, window.innerHeight);
    const B = board.getBoundingClientRect();
    el.style.left = `${at.x - B.left + board.scrollLeft}px`;
    el.style.top = `${at.y - B.top + board.scrollTop}px`;
  });
  if (!n) return null;
  return (
    <div ref={ref} class="tb-note tb-note--float" role="note" data-surface="paper">
      <ul>
        {n.lines.map((l, i) => (
          <li key={i}>
            <Rich text={l} />
          </li>
        ))}
      </ul>
    </div>
  );
}

const LONG_PRESS_MS = 420;

interface PickProps {
  view: OptionView;
  index: number;
  /** lg 패를 세워 놓는다 · row 좁은 화면: 작은 패 + 이름과 한 줄을 옆으로 */
  layout: 'lg' | 'row';
  onPress: () => void;
  /** 누를 수 없다 (눌러도 안 되는 소리만) */
  disabled?: boolean;
  /** 흐리게 (팔렸다, 치울 수 없는 것 등) */
  dim?: boolean;
  /** 치우기를 고르는 중이다: 치울 수 있는 것에 붓 자국이 걸린다 */
  striking?: boolean;
  /** 숫자 키를 적는다 */
  digit?: boolean;
  /** 표식 인장을 찍는 연출 (번쩍임 줄이기면 끈다) */
  stamp?: boolean;
  /** 패 아래에 붙는 것 (값 등) */
  footer?: ComponentChildren;
  /** 패 위에 얹는 것 (샀다 인장 등) */
  over?: ComponentChildren;
  /** 읽어 줄 말에 덧붙인다 (값, 못 사는 까닭) */
  extraLabel?: string;
  /** 돌리기 각 (손으로 놓은 듯 조금씩 삐뚤다) */
  tilt?: boolean;
}

export function Pick({ view, index, layout, onPress, disabled, dim, striking, digit, stamp, footer, over, extraLabel, tilt = true }: PickProps) {
  // 마우스(손가락)가 올라온 것과 초점이 간 것을 따로 센다: 마우스를 쓰는 동안 "더 보기"는 가리킨 패에만 붙는다
  const [hot, setHot] = useState(false);
  const [focused, setFocused] = useState(false);
  const press = useRef({ timer: 0, long: false });
  const more = detailHeld.value && (hot || (focused && inputMode.value === 'keys')) && view.detail.length > 0;
  const angle = tilt ? ((hashString(view.key) % 1000) / 1000 - 0.5) * 2.4 : 0;
  const strike = striking && view.banishable;
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => () => window.clearTimeout(press.current.timer), []);
  // 자세한 쪽지는 종이 밖(Board)에 뜬다: 종이 가장자리가 잘라 내지 않고, 판의 단추를 덮지 않는 자리에
  const detailKeyStr = view.detail.join('\n');
  useEffect(() => {
    const el = root.current;
    if (!more || !el) return undefined;
    pickNote.value = { anchor: el, lines: view.detail, mode: layout };
    return () => {
      if (pickNote.peek()?.anchor === el) pickNote.value = null;
    };
  }, [more, detailKeyStr, layout]);

  const endPress = (ev: PointerEvent): void => {
    window.clearTimeout(press.current.timer);
    if (ev.pointerType === 'touch') {
      setTouchDetail(false);
      setHot(false);
    }
  };

  const label = [view.sort, view.name, view.gives, view.line, extraLabel].filter(Boolean).join(', ');
  const cls = [
    'tb-pick',
    `tb-pick--${layout}`,
    view.card ? 'is-card' : 'is-slip',
    disabled ? 'is-disabled' : '',
    dim ? 'is-dim' : '',
    strike ? 'is-strike' : '',
    striking && !view.banishable ? 'is-off' : '',
    more ? 'is-more' : '',
    footer ? 'has-foot' : '',
  ].join(' ');

  return (
    <div ref={root} class={cls} style={{ '--i': index, '--tilt': `${angle.toFixed(2)}deg` }}>
      <button
        type="button"
        class="tb-pick__btn"
        aria-label={label}
        aria-disabled={disabled ? 'true' : undefined}
        onClick={() => {
          if (press.current.long) {
            press.current.long = false;
            return;
          }
          if (disabled) {
            uiSound('deny');
            return;
          }
          onPress();
        }}
        onPointerMove={(ev) => {
          if (hot || !pointerMoved(ev)) return;
          noteHover(ev.currentTarget, true);
          setHot(true);
        }}
        onPointerLeave={(ev) => {
          endPress(ev);
          noteHover(ev.currentTarget, false);
          setHot(false);
        }}
        onPointerDown={(ev) => {
          press.current.long = false;
          if (ev.pointerType !== 'touch') return;
          setHot(true);
          window.clearTimeout(press.current.timer);
          press.current.timer = window.setTimeout(() => {
            press.current.long = true;
            setTouchDetail(true);
          }, LONG_PRESS_MS);
        }}
        onPointerUp={endPress}
        onPointerCancel={endPress}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onContextMenu={(ev) => ev.preventDefault()}
      >
        {layout === 'lg' ? (
          <span class="tb-pick__face">
            <OptionFace view={view} size="lg" />
          </span>
        ) : (
          <>
            <span class="tb-pick__face">
              <OptionFace view={view} size="sm" />
            </span>
            <span class="tb-pick__text">
              <strong class="tb-pick__name">
                {view.name}
                {view.sort && <span class="tb-pick__sort">{view.sort}</span>}
              </strong>
              {view.gives && <span class="tb-pick__gives">{view.gives}</span>}
              {view.line && <span class="tb-pick__line">{view.line}</span>}
            </span>
          </>
        )}
        {strike && <span class="tb-pick__strike" aria-hidden="true" />}
      </button>
      {layout === 'lg' && view.sort && (
        <span class="tb-pick__tag" aria-hidden="true">
          {view.sort}
        </span>
      )}
      {view.mark && (
        <span class="tb-pick__mark" aria-hidden="true">
          <Seal label={view.mark.label} size={layout === 'lg' ? 'sm' : 'xs'} cut={view.mark.cut} stampIn={stamp} />
        </span>
      )}
      {over}
      {(digit || footer) && (
        <div class="tb-pick__foot">
          {/* 숫자 키는 키보드를 쥐고 있을 때만 적는다 (패드·터치에는 없는 키다) */}
          {digit && <KeyCap code={`Digit${index + 1}`} size="sm" class={`tb-pick__key ${inputDevice.value === 'keyboard' ? '' : 'is-gone'}`} />}
          {footer}
        </div>
      )}
    </div>
  );
}

/** "더 보기" 귀띔: 자세한 줄이 있는 것이 하나라도 있을 때만 */
export function MoreHint({ show }: { show: boolean }) {
  const key = detailKey.value;
  if (!show) return null;
  return (
    <p class="tb-more">
      {key ? (
        <>
          <KeyCap code={key} size="sm" />
          <span>{t('common.more')}</span>
        </>
      ) : (
        <span>{t('table.more')}</span>
      )}
    </p>
  );
}

/** 내 몫은 골랐고 함께하는 밤손님이 아직 고른다 */
export function Waiting() {
  return (
    <Board tone="dim" label={t('table.waiting')}>
      <Paper class="tb-sheet" tone="paper" lift={2} seed={3}>
        {/* 함께하기: 아직 고르는 밤손님의 이름까지 (src/ui/screens/run/coop) */}
        <WaitingFor />
      </Paper>
    </Board>
  );
}

// ── 엽전 ────────────────────────────────────────────────────────────────────

export function Coins({ n, class: cls, label }: { n: number | string; class?: string; label?: string }) {
  return (
    <span class={`tb-coins ${cls ?? ''}`} aria-label={label}>
      <IconCanvas icon={{ motif: 'coin' }} class="tb-coins__icon" fill={0.96} />
      <b class="num">{n}</b>
    </span>
  );
}

/** 단추 옆에 붙는 남은 횟수 */
export function Count({ n }: { n: number }) {
  return <span class="tb-count num">{n}</span>;
}
