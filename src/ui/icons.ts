/**
 * 도안으로 가는 길. 화면은 여기 icons 신호에서 도안을 꺼내 그린다.
 * 처음부터 진짜 도안(src/render/icons)이 꽂혀 있다. provideIcons 는 바꿔 끼울 때만 쓴다(개발용 견본 화면 등).
 */
import { signal } from '@preact/signals';
import { icons as motifs } from '@/render/icons';
import type { IconApi } from '@/render/icons/api';

/** 지금 쓰는 도안. 바뀌면 그림이 다시 그려진다. */
export const icons = signal<IconApi>(motifs);

export function provideIcons(api: IconApi): void {
  icons.value = api;
}
