/** subset.mjs 의 꼴. tests/ui 가 글꼴 파일이 소스와 맞는지 볼 때 쓴다. */
export interface FontFace {
  /** public/fonts/ 아래 파일 이름 */
  out: string;
  /** @font-face 의 이름 */
  family: string;
  weight: number;
  /** 원본 글꼴이 든 꾸러미 */
  pkg: string;
  src: string;
  name: string;
}

export const FACES: FontFace[];

/** 소스에 쓰인 글자 전부(정렬된 문자열) */
export function collectChars(root?: string): Promise<string>;
