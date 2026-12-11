import { useEffect, useState } from 'preact/hooks';
import { t } from '@/i18n/ko';
import { fontsReady } from '../fonts';
import { bootLine, markInked, readLeft } from './bootLine';
import './Boot.css';

/**
 * 글꼴과 콘텐츠를 읽는 동안: 종이 한 장, 붓으로 긋는 한 줄, 그 위에 이야기꾼의 한 줄(docs/plan/story.md 5.3).
 * 글꼴이 올라오기 전에는 붓만 긋는다(다른 글꼴로 먼저 쓰였다가 바뀌지 않게). 읽는 일이 길어져도 줄은 바꾸지 않는다.
 */
export function Boot() {
  const line = t(`boot.lines.${bootLine()}`);
  const [inked, setInked] = useState(false);
  useEffect(() => {
    let live = true;
    void fontsReady().then(() => {
      if (!live) return;
      markInked(performance.now());
      setInked(true);
    });
    return () => {
      live = false;
    };
  }, []);

  return (
    <section class="boot" role="status" aria-label={line}>
      {inked && (
        <p class="boot__say" aria-hidden="true">
          {line}
        </p>
      )}
      <span class="boot__line" />
    </section>
  );
}

/**
 * 제목 화면이 뜰 때 여는 화면의 줄이 아직 다 읽히지 않았으면(읽는 일이 빨리 끝났다) 그 위에 여는 화면을 조금 더 남겼다가 걷는다.
 * 누르거나 키를 치면 바로 걷힌다. 줄이 그려진 적이 없거나 읽을 만큼 보였으면 아무것도 그리지 않는다.
 */
export function BootVeil() {
  const [left] = useState(() => readLeft(performance.now()));
  const [gone, setGone] = useState(left <= 0);
  useEffect(() => {
    if (gone) return;
    const lift = (): void => setGone(true);
    window.addEventListener('keydown', lift, true);
    window.addEventListener('pointerdown', lift, true);
    return () => {
      window.removeEventListener('keydown', lift, true);
      window.removeEventListener('pointerdown', lift, true);
    };
  }, [gone]);
  if (gone) return null;
  return (
    <div
      class="boot boot--veil"
      aria-hidden="true"
      style={{ animationDelay: `${Math.round(left)}ms` }}
      onAnimationEnd={(ev) => {
        if (ev.target === ev.currentTarget) setGone(true);
      }}
    >
      <p class="boot__say">{t(`boot.lines.${bootLine()}`)}</p>
      <span class="boot__line" />
    </div>
  );
}
