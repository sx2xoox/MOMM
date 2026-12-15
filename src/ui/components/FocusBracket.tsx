import { useEffect, useRef } from 'preact/hooks';
import { inputMode } from '../nav';

/**
 * 초점 표시: 먹 꺾쇠. 키보드나 패드로 돌아다닐 때만 지금 서 있는 것의 네 귀에 걸린다.
 * 화면에 하나만 있고(App 이 깔아 둔다), 서 있는 것을 따라다닌다.
 */
export function FocusBracket() {
  const ref = useRef<HTMLDivElement>(null);
  const mode = inputMode.value;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (mode !== 'keys') {
      el.classList.remove('is-on');
      return;
    }
    let raf = 0;
    let last: Element | null = null;
    const follow = (): void => {
      raf = requestAnimationFrame(follow);
      const a = document.activeElement;
      if (!a || a === document.body || !(a instanceof HTMLElement) || a.hasAttribute('data-nofocusring')) {
        el.classList.remove('is-on');
        last = null;
        return;
      }
      const r = a.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) {
        el.classList.remove('is-on');
        return;
      }
      el.style.transform = `translate(${Math.round(r.left)}px, ${Math.round(r.top)}px)`;
      el.style.width = `${Math.round(r.width)}px`;
      el.style.height = `${Math.round(r.height)}px`;
      el.classList.add('is-on');
      if (a !== last) {
        // 밤 바탕 위에서는 종이색 꺾쇠
        el.classList.toggle('on-night', a.closest('[data-surface]')?.getAttribute('data-surface') === 'night');
        // 옮겨 설 때마다 꺾쇠가 한 번 조여든다
        el.classList.remove('is-snap');
        void el.offsetWidth;
        el.classList.add('is-snap');
        last = a;
      }
    };
    raf = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(raf);
  }, [mode]);

  return (
    <div ref={ref} class="focus-bracket" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
    </div>
  );
}
