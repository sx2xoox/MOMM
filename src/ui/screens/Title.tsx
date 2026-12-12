import { useState } from 'preact/hooks';
import { game, screen } from '@/game/bridge';
import { t } from '@/i18n/ko';
import { Upright, VLine, useCanvas } from '../components';
import { meta } from '../meta';
import { uiSound } from '../sound';
import { openHub } from '../state';
import { reducedMotion } from '../theme';
import { BootVeil } from './Boot';
import { drawTitleScene } from './titleScene';

interface Item {
  id: string;
  label: string;
  go: () => void;
}

/**
 * 제목 화면. 밤, 지붕 위의 닭, 아직 뜨지 않은 해. 제목은 오른쪽에 세로로 크게 서고,
 * 그 옆에 고를 것들이 세로글씨로 한 줄씩 선다. 붉은 것은 고른 자리의 인장 하나뿐이다.
 */
export function Title() {
  const still = reducedMotion();
  const ref = useCanvas((g, w, h, time) => drawTitleScene(g, w, h, still ? 0 : time), [still], !still, 30);

  const toHub = (tab: Parameters<typeof openHub>[0]) => () => {
    openHub(tab);
    screen.value = 'hub';
  };
  const hasRun = meta.save.value.run !== null;
  const items: Item[] = [
    { id: 'start', label: t('title.start'), go: toHub('depart') },
    ...(hasRun ? [{ id: 'resume', label: t('title.resume'), go: () => game.continueRun() }] : []),
    { id: 'together', label: t('title.together'), go: toHub('lobby') },
    { id: 'settings', label: t('title.settings'), go: toHub('settings') },
  ];
  // 하던 판이 있으면 이어하기가 먼저다
  const primary = hasRun ? 'resume' : 'start';
  const [hot, setHot] = useState(primary);

  return (
    <section class="title" data-surface="night">
      <canvas ref={ref} class="title__scene" aria-hidden="true" />
      <div class="title__grain" aria-hidden="true" />
      <div class="title__frame" aria-hidden="true" />

      <header class="title__head">
        <h1 class="title__name ink-rough" aria-label={t('title.name')}>
          <Upright text={t('title.name')} />
        </h1>
        <p class="title__tag">
          <VLine text={t('title.tagline')} />
        </p>
      </header>

      <nav class="title__menu" aria-label={t('title.name')} onPointerLeave={() => setHot(primary)}>
        {items.map((it) => (
          <button
            key={it.id}
            type="button"
            class={`title__item ${hot === it.id ? 'is-hot' : ''}`}
            aria-label={it.label}
            data-nav-default={it.id === primary ? '' : undefined}
            data-nofocusring=""
            onPointerEnter={() => setHot(it.id)}
            onFocus={() => setHot(it.id)}
            onClick={() => {
              uiSound(it.id === 'start' || it.id === 'resume' ? 'stamp' : 'page');
              it.go();
            }}
          >
            <span class="title__mark" aria-hidden="true" />
            <Upright text={it.label} />
          </button>
        ))}
      </nav>
      {/* 여는 화면의 한 줄이 번쩍 지나가지 않게: 다 읽힐 때까지 남았다가 걷힌다 */}
      <BootVeil />
    </section>
  );
}
