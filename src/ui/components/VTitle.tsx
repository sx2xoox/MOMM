import { Fishtail } from './Glyph';

interface Props {
  text: string;
  /** 제목 옆에 작게 서는 한 줄(가로쓰기 화면에서는 아래에 눕는다) */
  sub?: string;
  size?: 'md' | 'lg' | 'xl';
  /** 위아래 어미(물고기 꼬리) 표식 */
  fishtail?: boolean;
  /** 제목 단계. 화면 제목은 1 */
  level?: 1 | 2 | 3;
  class?: string;
}

/** 글자를 한 자씩 세워 쌓는다. writing-mode 보다 글자 사이가 고르다(글꼴마다 세로 간격이 달라서). */
export function Upright({ text, class: cls }: { text: string; class?: string }) {
  return (
    <span class={`upright ${cls ?? ''}`} aria-hidden="true">
      {[...text].map((c, i) => (c === ' ' ? <span key={i} class="upright__gap" /> : <span key={i}>{c}</span>))}
    </span>
  );
}

/**
 * 세로쓰기(writing-mode) 한 줄. 끝의 마침표는 글자 칸의 오른쪽 위에 선다 —
 * 그냥 두면 가로 글꼴의 점이 옆으로 누워 왼쪽 아래에 떨어진다. (가로로 눕는 화면에서는 CSS 가 제자리로 돌린다)
 */
export function VLine({ text }: { text: string }) {
  if (!text.endsWith('.')) return <>{text}</>;
  return (
    <>
      {text.slice(0, -1)}
      <span class="vdot">.</span>
    </>
  );
}

/**
 * 세로로 선 큰 제목. 옛 책의 판심처럼 위아래에 어미가 물린다.
 */
export function VTitle({ text, sub, size = 'lg', fishtail = true, level = 1, class: cls }: Props) {
  const H = `h${level}` as 'h1';
  return (
    <div class={`vtitle vtitle--${size} ${cls ?? ''}`}>
      {fishtail && <Fishtail class="vtitle__tail" />}
      <H class="vtitle__text ink-rough" aria-label={text}>
        <Upright text={text} />
      </H>
      {fishtail && <Fishtail class="vtitle__tail" flip />}
      {sub && (
        <p class="vtitle__sub">
          <VLine text={sub} />
        </p>
      )}
    </div>
  );
}
