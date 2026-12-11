/**
 * 사건: 제목(세로), 본문 세 줄까지(바탕체), 고를 말 몇 개(귀띔과 드는 엽전). 고르면 말들이 걷히고
 * 고른 말 · 뒤에 남은 한 줄 · 실제로 일어난 일이 적힌다. 그다음 "간다"(싸움이 붙었으면 "맞선다").
 * 엽전이 모자라 고를 말이 하나도 없으면 "지나간다"가 선다(막히지 않게).
 */
import { useEffect, useRef } from 'preact/hooks';
import { session } from '@/game/session';
import { hudTick, offer, offerKey, phase } from '@/game/state';
import { tx } from '@/i18n';
import { t } from '@/i18n/ko';
import type { Offer } from '@/sim/types';
import { Button, HwatuCard, IconCanvas, IconTile, KeyCap, tipProps } from '@/ui/components';
import { focusFirst } from '@/ui/nav';
import { uiSound } from '@/ui/sound';
import { ORDER, defineOverlay } from '../overlay';
import { eventChoices, findEvent, leadsToFight, viewGain } from './table/options';
import { Board, Coins, Sheet, useDigits, useNarrow, useReady } from './table/parts';
import './Event.css';

type EventOffer = Extract<Offer, { kind: 'event' }>;

function Event() {
  const o = offer.value;
  if (o === null || o.kind !== 'event') return null;
  return <Tale key={offerKey.value} o={o} />;
}

function Tale({ o }: { o: EventOffer }) {
  const narrow = useNarrow();
  const def = findEvent(o.eventId);
  const coins = hudTick.value?.coins ?? 0;
  const ready = useReady('event');
  const resolved = o.resolved;
  const choices = def ? eventChoices(def, coins, o.open) : [];
  const canPass = resolved === null && session.canLeaveEvent();
  // 고를 수 있는 말이 하나도 없으면 지나가는 길만 남는다: 또렷하게, 초점도 거기에
  const stuck = canPass && choices.every((c) => !c.ok);
  const fight = leadsToFight(o.gains);
  const ref = useRef<HTMLDivElement>(null);

  // 고른 뒤에는 넘어가는 인장에 초점을 둔다 (말 단추가 사라지므로)
  useEffect(() => {
    if (resolved !== null) focusFirst(ref.current);
  }, [resolved]);

  const choose = (i: number): void => {
    const c = choices[i];
    if (!c || resolved !== null || !ready()) return;
    if (!c.ok) {
      uiSound('deny');
      return;
    }
    if (session.eventChoose(i)) uiSound('stamp');
    else uiSound('deny');
  };
  const done = (): void => {
    if (resolved !== null && ready()) session.eventDone();
  };
  useDigits((i) => (resolved === null ? choose(i) : i === 0 && done()));

  const title = def ? tx(def.title) : t('table.unknown');
  return (
    <Board tone="night" label={title}>
      <Sheet title={title} seed={37} class="ev">
        <div class="ev__wrap" ref={ref}>
          <div class="ev__head">
            {def && <IconTile icon={def.icon} size={narrow ? 'md' : 'lg'} label={title} class="tb-tile ev__art" />}
            <div class="ev__body">
              {(def?.body ?? []).slice(0, 3).map((l, i) => (
                <p key={i}>{tx(l)}</p>
              ))}
            </div>
          </div>

          {resolved === null ? (
            <ol class="ev__choices">
              {choices.map((c, i) => (
                <li key={i}>
                  <button
                    type="button"
                    class={`ev__choice ${c.ok ? '' : 'is-poor'}`}
                    aria-disabled={c.ok ? undefined : 'true'}
                    aria-label={[c.label, c.hint, c.cost > 0 ? `${t('table.shop.purse')} ${c.cost}` : '', c.ok ? '' : t(c.noCards ? 'table.event.noCards' : 'table.event.poor')]
                      .filter(Boolean)
                      .join(', ')}
                    onClick={() => choose(i)}
                    {...tipProps(c.ok ? null : { name: c.label, desc: t(c.noCards ? 'table.event.noCards' : 'table.event.poor') })}
                  >
                    {!narrow && <KeyCap code={`Digit${i + 1}`} size="sm" class="ev__key" />}
                    <span class="ev__say">
                      <strong>{c.label}</strong>
                      {c.hint && <span class="ev__hint">{c.hint}</span>}
                    </span>
                    {c.cost > 0 && <Coins n={c.cost} class={`ev__cost ${c.ok ? '' : 'is-poor'}`} />}
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <div class="ev__after" aria-live="polite">
              {choices[resolved] && <p class="ev__chosen">{choices[resolved]!.label}</p>}
              {o.after && <p class="ev__afterline">{tx(o.after)}</p>}
              {(o.gains ?? []).length > 0 && (
                <ul class="ev__gains">
                  {(o.gains ?? []).map((g, i) => {
                    const v = viewGain(g);
                    return (
                      <li key={i} class={`ev__gain is-${v.tone}`} style={{ '--i': i }}>
                        <span class="ev__gainmark" aria-hidden="true">
                          {v.card ? <HwatuCard card={v.card} size="sm" /> : v.icon ? <IconCanvas icon={v.icon} fill={0.92} /> : <i />}
                        </span>
                        <span>{v.text}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {(canPass || resolved !== null) && (
            <div class="tb-acts ev__acts">
              {canPass && (
                <Button
                  variant={stuck ? 'text' : 'quiet'}
                  autoFocus={stuck}
                  onPress={() => ready() && session.leaveOffer()}
                  tip={{ name: t('table.event.pass'), desc: t('table.event.passTip') }}
                >
                  {t('table.event.pass')}
                </Button>
              )}
              <span class="tb-acts__gap" />
              {resolved !== null && (
                <Button variant="primary" sealSize="md" onPress={done} autoFocus>
                  {fight ? t('table.event.fight') : t('table.event.go')}
                </Button>
              )}
            </div>
          )}
        </div>
      </Sheet>
    </Board>
  );
}

defineOverlay({ id: 'event', order: ORDER.table, when: () => phase.value === 'offer' && offer.value?.kind === 'event', Component: Event });
