/**
 * 글꼴. 파일은 public/fonts/ 에 있고(@font-face 는 src/styles/fonts.css), 여기서는 이름과 준비 여부만 다룬다.
 *
 *  display  Hahmlet Black — 목판 제목 글씨의 무게. 제목, 큰 숫자, 인장 글자.
 *  read     Gowun Batang — 붓 끝이 남은 바탕체. 이야기 줄, 이름.
 *  ui       IBM Plex Sans KR — 작은 크기에서 또렷한 고딕. 이름표와 빽빽한 글. 숫자 폭이 처음부터 같다.
 */
export const FONT = {
  display: "'Cheotdak Display', 'Hahmlet', 'Nanum Myeongjo', 'AppleMyungjo', 'Batang', serif",
  read: "'Cheotdak Read', 'Gowun Batang', 'Nanum Myeongjo', 'AppleMyungjo', 'Batang', serif",
  ui: "'Cheotdak UI', 'IBM Plex Sans KR', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif",
  /** 줄 맞춰 서는 숫자. 캔버스에서도 폭이 같다(글꼴 자체가 고정폭 숫자). */
  num: "'Cheotdak UI', 'IBM Plex Sans KR', 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans KR', sans-serif",
} as const;

export type FontRole = keyof typeof FONT;

/** 준비를 기다릴 글꼴들. 글꼴 파일 하나에 한 줄. */
const FACES: ReadonlyArray<{ css: string; sample: string }> = [
  { css: "900 32px 'Cheotdak Display'", sample: '첫닭 0' },
  { css: "400 16px 'Cheotdak Read'", sample: '닭이 울기 전에.' },
  { css: "700 16px 'Cheotdak Read'", sample: '밤손님' },
  { css: "400 14px 'Cheotdak UI'", sample: '깃털 12' },
  { css: "600 14px 'Cheotdak UI'", sample: '깃털 12' },
];

/** 글꼴이 늦더라도 이 시간이 지나면 넘어간다. 화면이 글꼴 때문에 멈춰 있으면 안 된다. */
const GIVE_UP_MS = 2500;

let ready: Promise<void> | null = null;

/**
 * 화면 글꼴이 모두 올라올 때까지 기다린다. 이 뒤에는 캔버스에 글을 써도 글꼴이 바뀌지 않는다.
 * 여러 번 불러도 한 번만 기다린다.
 */
export function fontsReady(): Promise<void> {
  if (ready) return ready;
  if (typeof document === 'undefined' || !document.fonts) {
    ready = Promise.resolve();
    return ready;
  }
  const loads = Promise.all(FACES.map((f) => document.fonts.load(f.css, f.sample).catch(() => []))).then(() => undefined);
  const giveUp = new Promise<void>((resolve) => setTimeout(resolve, GIVE_UP_MS));
  ready = Promise.race([loads, giveUp]);
  return ready;
}
