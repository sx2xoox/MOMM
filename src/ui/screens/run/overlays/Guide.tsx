/**
 * 첫 판의 안내. 싸움 위에 가는 종이 띠 하나가 뜬다: 몇 번째 안내인지, 이야기꾼의 한 줄, 누를 글쇠, 알았다 · 안내를 그만 본다.
 *  - 줄에는 글쇠 이름이 없다(docs/plan/story.md 5.5). 누를 글쇠는 지금 쓰는 기기에 맞춰 그림으로 옆에 붙는다.
 *  - 아래 싸움터를 막지 않는다(뿌리는 누름을 흘려보내고 단추만 받는다).
 *  - 해 보이면 저절로 닫힌다(세션이 판단한다). 고르기 안내는 고를 판을 가리지 않게 아래에 뜬다.
 * 조작: 마우스 · 터치로 단추를 누른다. 키보드와 패드는 싸움에 쓰이므로 이 띠는 키를 가로채지 않는다.
 */
import { session } from '@/game/session';
import { guide } from '@/game/state';
import { t } from '@/i18n/ko';
import { inputDevice } from '@/ui/detail';
import { Button, KeyCap, Paper } from '../../../components';
import { meta } from '../../../meta';
import { ORDER, defineOverlay } from '../overlay';
import { guideKeys } from './night/logic';
import { calm } from './night/parts';
import './Guide.css';

function GuideOverlay() {
  const g = guide.value!;
  const keys = guideKeys(g.id, inputDevice.value, meta.save.value.settings);
  return (
    <section class={`rguide rguide--${g.id === 'pick' ? 'low' : 'high'} ${calm() ? 'is-calm' : ''}`} data-pass="" aria-live="polite" aria-label={t('night.guide.label')}>
      <Paper key={g.id} class="rguide__strip" tone="lit" lift={2} seed={g.id.length * 5 + g.index + 2} rough={1.2} step={26}>
        <div class="rguide__row" data-hit="">
          {/* 손에 익힐 셋만 번호가 있다. 그 일이 벌어질 때 뜨는 안내는 번호 없이 */}
          {g.total > 0 && (
            <span class="rguide__count num" aria-label={`${g.index} / ${g.total}`}>
              {g.index}
              <small>/{g.total}</small>
            </span>
          )}
          <p class="rguide__text">{g.text}</p>
          {/* 넓은 화면에서는 한 줄에 그대로 서고, 좁은 화면에서는 둘째 줄이 된다 (글쇠 왼쪽 · 단추 오른쪽) */}
          <div class="rguide__foot">
            {keys.length > 0 && (
              <span class="rguide__keys">
                {keys.map((k) => (
                  <KeyCap key={k} code={k} size="sm" />
                ))}
              </span>
            )}
            <span class="rguide__acts">
              <Button onPress={() => session.dismissGuide()}>{t('core.guide.ok')}</Button>
              <Button variant="quiet" onPress={() => session.dismissGuide(true)}>
                {t('core.guide.never')}
              </Button>
            </span>
          </div>
        </div>
      </Paper>
    </section>
  );
}

defineOverlay({
  id: 'guide',
  order: ORDER.guide,
  when: () => guide.value !== null,
  Component: GuideOverlay,
});
