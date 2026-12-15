/**
 * 보상·보따리: 싸움을 넘기고(또는 보따리를 풀고) 챙길 것 셋 가운데 하나를 고른다.
 * 엽전·회복·황금알은 이미 받은 것이라 위에 한 줄로 적기만 한다. 아무것도 챙기지 않고 넘기면 엽전 몇 닢을 받는다.
 */
import { session } from '@/game/session';
import { offer, offerKey, phase, waitingOn } from '@/game/state';
import type { Offer } from '@/sim/types';
import { t } from '@/i18n/ko';
import { Button, IconCanvas } from '@/ui/components';
import { uiSound } from '@/ui/sound';
import { ORDER, defineOverlay } from '../overlay';
import { blindView, rewardLine, viewOption } from './table/options';
import { Board, Coins, MoreHint, Pick, Sheet, Waiting, useCalm, useDigits, useNarrow, useReady } from './table/parts';

type RewardOffer = Extract<Offer, { kind: 'reward' }>;

function Reward() {
  const o = offer.value;
  const key = offerKey.value;
  if (o === null || o.kind !== 'reward') return waitingOn.value.length > 0 ? <Waiting /> : null;
  return <Table key={key} o={o} />;
}

function Table({ o }: { o: RewardOffer }) {
  const narrow = useNarrow();
  const calm = useCalm();
  // 엎어 둔 패(blindCards): 패는 뒷면만 보인다
  const views = o.options.map((opt) => (o.blind ? blindView(viewOption(opt)) : viewOption(opt)));
  const ready = useReady(views.map((v) => v.key).join('|'));

  const pick = (i: number): void => {
    if (!views[i] || !ready()) return;
    uiSound('tap');
    if (!session.choose(i)) uiSound('deny');
  };
  useDigits(pick);

  const heal = Math.round(o.heal ?? 0);
  const eggs = o.eggs ?? 0;
  const skipCoins = o.skipCoins ?? 0;
  const spoils = o.coins > 0 || heal > 0 || eggs > 0;
  return (
    <Board tone="dim" label={t('table.reward.title')}>
      <Sheet title={t('table.reward.title')} sub={o.opening ? t('table.reward.opening') : rewardLine(o.from)} seed={o.from === 'chest' ? 17 : 13}>
        <p class="tb-status">
          {spoils && (
            <>
              {o.coins > 0 && (
                <span class="tb-status__gain">
                  <Coins n={t('table.reward.coins', { n: o.coins })} />
                </span>
              )}
              {heal > 0 && (
                <span class="tb-status__gain">
                  <IconCanvas icon={{ motif: 'persimmon' }} fill={0.96} />
                  {t('table.reward.heal', { n: heal })}
                </span>
              )}
              {eggs > 0 && (
                <span class="tb-status__gain">
                  <IconCanvas icon={{ motif: 'goldegg' }} fill={0.96} />
                  {t('table.reward.eggs', { n: eggs })}
                </span>
              )}
            </>
          )}
        </p>
        <div class="tb-row" role="group">
          {views.map((v, i) => (
            <Pick key={`${i}:${v.key}`} view={v} index={i} layout={narrow ? 'row' : 'lg'} tilt={!narrow} onPress={() => pick(i)} digit={!narrow} stamp={!calm} />
          ))}
        </div>
        <div class="tb-acts">
          <span class="tb-acts__gap" />
          <MoreHint show={views.some((v) => v.detail.length > 0)} />
          <Button
            variant="quiet"
            onPress={() => ready() && session.skipOffer()}
            tip={{ name: t('table.skip'), desc: skipCoins > 0 ? t('table.reward.skipTip', { n: skipCoins }) : t('table.skipTip') }}
          >
            {t('table.skip')}
            {skipCoins > 0 && <Coins n={`+${skipCoins}`} class="reward__skip" />}
          </Button>
        </div>
      </Sheet>
    </Board>
  );
}

defineOverlay({
  id: 'reward',
  order: ORDER.table,
  when: () => phase.value === 'offer' && (offer.value?.kind === 'reward' || (offer.value === null && waitingOn.value.length > 0)),
  Component: Reward,
});
