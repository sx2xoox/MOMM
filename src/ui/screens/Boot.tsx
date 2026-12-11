import { useEffect, useState } from 'preact/hooks';
import { t } from '@/i18n/ko';
import { fontsReady } from '../fonts';
import { bootLine } from './bootLine';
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
      if (live) setInked(true);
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
