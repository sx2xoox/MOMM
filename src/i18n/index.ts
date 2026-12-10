import type { LText } from '@/sim/types';

export type Lang = 'ko' | 'en';

let current: Lang = 'ko';
const listeners = new Set<(l: Lang) => void>();

export const getLang = (): Lang => current;

export function setLang(l: Lang): void {
  if (l === current) return;
  current = l;
  listeners.forEach((f) => f(l));
}

export function onLangChange(f: (l: Lang) => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

/** 콘텐츠의 글을 지금 언어로. 번역이 없으면 한국어. */
export function tx(t: LText | string | null | undefined): string {
  if (t == null) return '';
  if (typeof t === 'string') return t;
  return (current === 'en' ? t.en : undefined) ?? t.ko;
}

/** 간단한 끼워넣기: fmt('{n}경', {n: 3}) → '3경' */
export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
}
