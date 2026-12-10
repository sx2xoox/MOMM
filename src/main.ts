/**
 * 첫닭 — 들어오는 문.
 * 순서: 색과 종이결 → 화면 틀(준비 화면) → 글꼴 → 콘텐츠 → 굴(저장) → 제목.
 * 게임 쪽(판을 돌리는 것, 소리, 입력)은 여기서 화면 틀에 꽂는다.
 */
import '@/styles/index.css';
import { screen } from '@/game/bridge';
import { icons } from '@/render/icons';
import { mountUi } from '@/ui/app';
import { fontsReady } from '@/ui/fonts';
import { provideIcons } from '@/ui/icons';
import { meta } from '@/ui/meta';
import { rigPainter } from '@/ui/rigPainter';
import { provideSubjectPainter } from '@/ui/subjects';
import { applyTheme } from '@/ui/theme';

async function boot(): Promise<void> {
  const root = document.getElementById('app');
  if (!root) return;

  applyTheme();
  provideIcons(icons);
  provideSubjectPainter(rigPainter);
  mountUi(root);

  // 글꼴이 올라온 뒤에 글이 보이게 한다. 캔버스에 쓰는 글도 이 뒤로는 바뀌지 않는다
  await fontsReady();
  try {
    await import('@/content');
  } catch (err) {
    // 콘텐츠 파일 하나가 잘못돼도 준비 화면에 갇히지는 않는다
    console.error('[첫닭] 콘텐츠를 읽지 못했다', err);
  }

  const dev = import.meta.env.DEV ? await import('@/ui/dev/harness') : null;
  await dev?.devBefore();
  meta.load();
  screen.value = 'title';
  dev?.devAfter();
}

void boot();
