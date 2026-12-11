/**
 * 쉼터: 쉬거나(체력) 단련하거나(연장, 다 올랐으면 재주 하나). 둘 가운데 하나, 또는 그냥 지나간다.
 * 할 수 없는 쪽은 흐리고 까닭을 한 줄로 적는다(체력이 가득하다 · 오늘 밤은 눈을 붙일 수 없다 · 더 올릴 것이 없다).
 */
import { session } from '@/game/session';
import { hudTick, offer, offerKey, phase } from '@/game/state';
import { t } from '@/i18n/ko';
import type { Offer } from '@/sim/types';
import { Button, Meter } from '@/ui/components';
import { uiSound } from '@/ui/sound';
import { ORDER, defineOverlay } from '../overlay';
import { restViews } from './table/options';
import { Board, Pick, Sheet, useDigits, useNarrow, useReady } from './table/parts';
import './Rest.css';

type RestOffer = Extract<Offer, { kind: 'rest' }>;

function Rest() {
  const o = offer.value;
  if (o === null || o.kind !== 'rest') return null;
  return <Fire key={offerKey.value} o={o} />;
}

function Fire({ o }: { o: RestOffer }) {
  const narrow = useNarrow();
  const h = hudTick.value;
  const hp = h?.hp ?? 0;
  const maxHp = h?.maxHp ?? 0;
  const ready = useReady('rest');
  const { heal, train } = restViews(o, hp, maxHp);
  const can = [o.canHeal, o.canTrain];

  const choose = (i: number): void => {
    if (!ready() || i > 1) return;
    if (!can[i]) {
      uiSound('deny');
      return;
    }
    uiSound('tap');
    if (!session.restChoose(i === 0 ? 'heal' : 'train')) uiSound('deny');
  };
  useDigits(choose);

  return (
    <Board tone="night" label={t('table.rest.title')}>
      <Sheet title={t('table.rest.title')} sub={t('table.rest.sub')} seed={31} class="rest">
        <div class="tb-status rest__hp">
          <span class="tb-status__gain">
            <span class="rest__k">{t('table.shop.hp')}</span>
            <Meter value={hp} max={maxHp} tone="jade" size="sm" label={t('table.shop.hp')} class="rest__meter" />
            <b class="num">
              {Math.ceil(hp)}/{Math.ceil(maxHp)}
            </b>
          </span>
        </div>
        <div class="tb-row rest__row" role="group">
          {[heal, train].map((v, i) => (
            <Pick
              key={v.key}
              view={v}
              index={i}
              layout={narrow ? 'row' : 'lg'}
              tilt={!narrow}
              onPress={() => choose(i)}
              disabled={!can[i]}
              dim={!can[i]}
              digit={!narrow}
            />
          ))}
        </div>
        <div class="tb-acts">
          {/* 둘 다 못 하면 지나가는 길만 남는다: 또렷하게, 초점도 거기에 */}
          <span class="tb-acts__gap" />
          <Button
            variant={can.some(Boolean) ? 'quiet' : 'text'}
            autoFocus={!can.some(Boolean)}
            onPress={() => ready() && session.leaveOffer()}
            tip={{ name: t('table.rest.pass'), desc: t('table.rest.passTip') }}
          >
            {t('table.rest.pass')}
          </Button>
        </div>
      </Sheet>
    </Board>
  );
}

defineOverlay({ id: 'rest', order: ORDER.table, when: () => phase.value === 'offer' && offer.value?.kind === 'rest', Component: Rest });
