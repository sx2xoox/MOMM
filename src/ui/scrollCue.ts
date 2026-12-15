/**
 * 넘치는 두루마리(미는 상자)에 "더 있다"는 표를 단다.
 * 더 있는 쪽 끝에 작은 어미 표(▼ 꼴, theme.ts 의 --cue-down/--cue-up/--cue-right)가 찍힌다 — 마지막 줄이
 * 상자 끝에 반쯤 걸려 잘려 보여도 망가진 것이 아니라 밀면 이어진다는 것을 알린다.
 * 좁은 화면에서 옆으로 미는 칸 줄(.xscroll: 출발의 밤손님 줄, 살림판)에는 같은 표를 눕혀 오른쪽 끝에 단다(styles/pages.css).
 *
 * 상자에는 data-more="down" | "up" | "both" 와 data-more-x="right" | "left" | "both" 가 붙는다. 그림은 styles/base.css(세로)와 pages.css(가로)가 맡는다.
 */

/** 미는 상자들 (styles 에서 overflow: auto 인 것) */
export const SCROLLERS = '.scroll, .hub__page, .depart__guest, .home__slip, .set__page, .xscroll';

/** 넘친 양(px)이 이만큼은 돼야 표를 단다 — 테두리 몇 px 이 넘친 것에 표를 달면 거짓말이다 */
const SLACK = 8;

export type More = 'down' | 'up' | 'both' | null;

/** 상자의 미는 상태 → 표 */
export function moreOf(scrollTop: number, scrollHeight: number, clientHeight: number): More {
  const room = scrollHeight - clientHeight;
  if (room <= SLACK) return null;
  const up = scrollTop > SLACK;
  const down = scrollTop < room - SLACK;
  return up && down ? 'both' : down ? 'down' : up ? 'up' : null;
}

/** 옆으로 미는 상태 → 표 (왼쪽 끝에서는 오른쪽만, 오른쪽 끝에서는 왼쪽만) */
export function moreXOf(scrollLeft: number, scrollWidth: number, clientWidth: number): MoreX {
  const v = moreOf(scrollLeft, scrollWidth, clientWidth);
  return v === 'down' ? 'right' : v === 'up' ? 'left' : v;
}

export type MoreX = 'right' | 'left' | 'both' | null;

function mark(el: HTMLElement, key: 'more' | 'moreX', v: string | null): void {
  if (v) {
    if (el.dataset[key] !== v) el.dataset[key] = v;
  } else if (el.dataset[key]) {
    delete el.dataset[key];
  }
}

function update(el: Element): void {
  if (!(el instanceof HTMLElement) || el instanceof HTMLTextAreaElement) return;
  mark(el, 'more', moreOf(el.scrollTop, el.scrollHeight, el.clientHeight));
  mark(el, 'moreX', moreXOf(el.scrollLeft, el.scrollWidth, el.clientWidth));
}

/** 화면 뿌리에 단다. 돌려받은 함수를 부르면 뗀다 */
export function installScrollCues(root: HTMLElement): () => void {
  const watched = new Set<Element>();
  let raf = 0;
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => soon()) : null;

  function refresh(): void {
    raf = 0;
    for (const el of watched) {
      if (el.isConnected) continue;
      ro?.unobserve(el);
      watched.delete(el);
    }
    root.querySelectorAll(SCROLLERS).forEach((el) => {
      if (!watched.has(el)) {
        watched.add(el);
        ro?.observe(el);
      }
      update(el);
    });
  }
  function soon(): void {
    if (!raf) raf = requestAnimationFrame(refresh);
  }

  // 화면이 바뀌거나 목록이 늘고 줄면 다시 잰다 (data-more 를 다는 것은 attributes 라 여기에 걸리지 않는다)
  const mo = new MutationObserver(soon);
  mo.observe(root, { childList: true, subtree: true, characterData: true });
  const onScroll = (ev: Event): void => {
    const t = ev.target;
    if (t instanceof Element && t.matches(SCROLLERS)) update(t);
  };
  root.addEventListener('scroll', onScroll, true);
  window.addEventListener('resize', soon);
  soon();

  return () => {
    if (raf) cancelAnimationFrame(raf);
    mo.disconnect();
    ro?.disconnect();
    root.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('resize', soon);
    watched.clear();
  };
}
