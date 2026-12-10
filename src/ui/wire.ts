/**
 * 화면 틀을 소리꾼과 입력 관리자에 잇는다.
 * 화면은 둘의 규격(타입)만 안다 — 실제 것은 문(src/main.ts)이 만들어 넘겨준다.
 *
 *  소리   몸짓마다 audio.unlock()(열릴 때까지) · 화면 소리(uiSound) → audio.play('ui_*')
 *         · 설정의 소리 크기 → audio.setVolumes · 제목과 굴의 음악
 *  입력   메뉴 신호(패드의 방향·확인·뒤로, 키보드의 WASD) → 길잡이(nav) · "더 보기"(패드 Y 등) → 풍선의 2단
 *         · 마지막으로 쓴 장치 → 풍선의 키 표시 · 제목과 굴에서는 싸움 조작을 끈다
 */
import { effect } from '@preact/signals';
import type { AudioApi } from '@/audio/api';
import { screen } from '@/game/bridge';
import type { InputManager } from '@/input/types';
import { provideDetailSignal, provideInputDevice } from './detail';
import { meta } from './meta';
import { menuEvent } from './nav';
import { UI_SOUND, provideSound } from './sound';

export interface UiServices {
  audio?: AudioApi | null;
  input?: InputManager | null;
  /** 패드의 "더 보기" 단추 이름 (풍선에 적는다). 입력 쪽의 PAD_LABEL.detail */
  padDetailLabel?: string;
}

/** 돌려받은 함수를 부르면 전부 끊는다 */
export function wireUi({ audio, input, padDetailLabel }: UiServices): () => void {
  const offs: Array<() => void> = [];

  if (audio) {
    // 소리는 사람이 누르거나 친 뒤에야 낼 수 있다. 브라우저마다 받아 주는 몸짓이 달라서(iOS 는 손을 뗄 때)
    // 소리가 실제로 열릴 때까지 몸짓마다 다시 부른다
    if (typeof window !== 'undefined') {
      const GESTURES = ['pointerdown', 'pointerup', 'keydown', 'touchend', 'click'] as const;
      const unlock = (): void => {
        audio.unlock();
        if (audio.unlocked) stop();
      };
      const stop = (): void => {
        for (const g of GESTURES) window.removeEventListener(g, unlock, true);
      };
      for (const g of GESTURES) window.addEventListener(g, unlock, true);
      offs.push(stop);
    }

    provideSound((name) => audio.play(UI_SOUND[name]));
    offs.push(() => provideSound(null));

    offs.push(
      effect(() => {
        const st = meta.save.value.settings;
        audio.setVolumes(st.master, st.music, st.sfx);
      }),
    );

    // 제목과 굴의 음악만 여기서 고른다. 판 안('run')의 음악은 게임 루프가 정한다
    offs.push(
      effect(() => {
        const s = screen.value;
        if (s === 'title') audio.music({ scene: 'title' });
        else if (s === 'hub') audio.music({ scene: 'hub' });
      }),
    );
  }

  if (input) {
    provideDetailSignal(input.detailHeld);
    provideInputDevice(input.device, padDetailLabel);
    offs.push(() => {
      provideDetailSignal(null);
      provideInputDevice(null);
    });

    // 제목과 굴에서는 싸움 조작(WASD·Space·화면 막대)을 끄고 메뉴 신호만 받는다.
    // 판 안('run')에서 켜고 끄는 것은 게임 루프가 한다(싸움 중 켬, 지도·고르기·멈춤 중 끔)
    offs.push(
      effect(() => {
        if (screen.value !== 'run') input.setEnabled(false);
      }),
    );

    offs.push(
      input.onMenu((e) => {
        // 멈춤은 화면 틀의 일이 아니다(게임 루프가 듣는다)
        if (e === 'pause') return;
        // 패드만 쥔 사람은 누를 일도 키를 칠 일도 없다. 브라우저가 받아 주는 곳에서는 이것으로 소리가 열린다
        if (audio && !audio.unlocked) audio.unlock();
        menuEvent(e);
      }),
    );
  }

  return () => {
    for (const off of offs.splice(0).reverse()) off();
  };
}
