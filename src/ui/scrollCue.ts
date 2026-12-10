/**
 * 넘치는 두루마리(세로로 미는 상자)에 "더 있다"는 표를 단다.
 * 더 있는 쪽 끝에 작은 어미 표(▼ 꼴, theme.ts 의 --cue-down/--cue-up)가 찍힌다 — 마지막 줄이
 * 상자 끝에 반쯤 걸려 잘려 보여도 망가진 것이 아니라 밀면 이어진다는 것을 알린다.
 *
 * 상자에는 data-more="down" | "up" | "both" 가 붙고, 그림은 styles/base.css 가 맡는다.
 */

/** 세로로 미는 상자들 (styles 에서 overflow: auto 인 것) */
export const SCROLLERS = '.scroll, .hub__page, .depart__guest, .home__slip, .set__page';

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

function update(el: Element): void {
  if (!(el instanceof HTMLElement) || el instanceof HTMLTextAreaElement) return;
  const more = moreOf(el.scrollTop, el.scrollHeight, el.clientHeight);
  if (more) {
    if (el.dataset.more !== more) el.dataset.more = more;
  } else if (el.dataset.more) {
    delete el.dataset.more;
  }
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
