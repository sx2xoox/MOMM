/**
 * 단계 올림: 낟알이 차면 싸움터가 멈추고 어두워지며, 고를 것 서넛이 화투처럼 깔린다.
 * 누르거나 1·2·3 으로 고른다. 다시 뽑기·치우기는 남은 횟수와 함께, 넘기기는 조용한 글 단추로.
 * 치우기를 누르면 치울 수 있는 것(패·새 재주)에 붓 자국이 걸리고, 그다음 누른 것을 치운다(Esc 로 그만둔다).
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { session } from '@/game/session';
import { offer, offerKey, phase, waitingOn } from '@/game/state';
import type { Offer } from '@/sim/types';
import { t } from '@/i18n/ko';
import { Button } from '@/ui/components';
import { pushBack } from '@/ui/nav';
import { uiSound } from '@/ui/sound';
import { ORDER, defineOverlay } from '../overlay';
import { blindView, viewOption } from './table/options';
import { Board, Count, MoreHint, Pick, Sheet, Waiting, useCalm, useDigits, useNarrow, useReady } from './table/parts';

type LevelUpOffer = Extract<Offer, { kind: 'levelup' }>;

function LevelUp() {
  const o = offer.value;
  const key = offerKey.value;
  if (o === null || o.kind !== 'levelup') return waitingOn.value.length > 0 ? <Waiting /> : null;
  return <Table key={key} o={o} />;
}

function Table({ o }: { o: LevelUpOffer }) {
  const narrow = useNarrow();
  const calm = useCalm();
  const [striking, setStriking] = useState(false);
  // 이 판에서 한 번이라도 있었던 횟수: 다 쓰고 나면 단추를 흐리게 남긴다 (줄이 흔들리지 않게)
  const had = useRef({ rerolls: 0, banishes: 0 });
  had.current.rerolls = Math.max(had.current.rerolls, o.rerolls);
  had.current.banishes = Math.max(had.current.banishes, o.banishes);
  // 엎어 둔 패(blindCards): 패는 뒷면만 보인다
  const views = o.options.map((opt) => (o.blind ? blindView(viewOption(opt)) : viewOption(opt)));
  const ready = useReady(views.map((v) => v.key).join('|'));
  const canStrike = o.banishes > 0 && views.some((v) => v.banishable);

  // 치울 것을 고르는 중에는 Esc(패드 B)가 그것만 그만둔다
  useEffect(() => (striking ? pushBack(() => setStriking(false)) : undefined), [striking]);
  useEffect(() => {
    if (striking && !canStrike) setStriking(false);
  }, [striking, canStrike]);

  const pick = (i: number): void => {
    const v = views[i];
    if (!v || !ready()) return;
    if (striking) {
      if (!v.banishable || !session.banish(i)) {
        uiSound('deny');
        return;
      }
      uiSound('stamp');
      setStriking(false);
      return;
    }
    uiSound('tap');
    if (!session.choose(i)) uiSound('deny');
  };
  useDigits(pick);

  const reroll = (): void => {
    if (o.rerolls <= 0 || !session.reroll()) return;
    setStriking(false);
    uiSound('page');
  };

  const more = views.some((v) => v.detail.length > 0);
  return (
    <Board tone="dim" label={t('table.levelup.title')}>
      <Sheet title={t('table.levelup.title')} sub={t('table.levelup.sub')} seed={11}>
        <p class="tb-status" aria-live="polite">
          {striking ? <span class="tb-status__alert">{t('table.banishing')}</span> : o.pending > 0 ? <span>{t('table.levelup.pending', { n: o.pending })}</span> : null}
        </p>
        <div class="tb-row" role="group">
          {views.map((v, i) => (
            <Pick
              key={`${i}:${v.key}`}
              view={v}
              index={i}
              layout={narrow ? 'row' : 'lg'}
              tilt={!narrow}
              onPress={() => pick(i)}
              striking={striking}
              disabled={striking && !v.banishable}
              digit={!narrow}
              stamp={!calm}
            />
          ))}
        </div>
        <div class="tb-acts">
          {had.current.rerolls > 0 && (
            <Button onPress={reroll} disabled={o.rerolls <= 0} tip={{ name: t('table.reroll'), desc: t('table.rerollTip') }}>
              {t('table.reroll')}
              <Count n={o.rerolls} />
            </Button>
          )}
          {had.current.banishes > 0 && (
            <Button
              onPress={() => setStriking((s) => !s)}
              disabled={!striking && !canStrike}
              active={striking}
              tip={{ name: t('table.banish'), desc: t('table.banishTip'), detail: [t('table.banishNo')] }}
            >
              {striking ? t('table.banishStop') : t('table.banish')}
              <Count n={o.banishes} />
            </Button>
          )}
          <span class="tb-acts__gap" />
          <MoreHint show={more} />
          <Button variant="quiet" onPress={() => ready() && session.skipOffer()} tip={{ name: t('table.skip'), desc: t('table.skipTip') }}>
            {t('table.skip')}
          </Button>
        </div>
      </Sheet>
    </Board>
  );
}

defineOverlay({ id: 'levelup', order: ORDER.table, when: () => phase.value === 'levelup', Component: LevelUp });
