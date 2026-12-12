/**
 * 사건: 제목(세로), 본문 세 줄까지(바탕체), 고를 말 몇 개(귀띔과 드는 엽전). 고르면 말들이 걷히고
 * 고른 말 · 뒤에 남은 한 줄 · 실제로 일어난 일이 적힌다. 그다음 "간다"(싸움이 붙었으면 "맞선다").
 * 엽전이 모자라 고를 말이 하나도 없으면 "지나간다"가 선다(막히지 않게).
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { session } from '@/game/session';
import { hudTick, offer, offerKey, phase } from '@/game/state';
import { tx } from '@/i18n';
import { t } from '@/i18n/ko';
import type { Offer } from '@/sim/types';
import { Button, HwatuCard, IconCanvas, IconTile, KeyCap, tipProps } from '@/ui/components';
import { detailHeld, noteHover, pointerMoved, setTouchDetail } from '@/ui/detail';
import { focusFirst, inputMode } from '@/ui/nav';
import { uiSound } from '@/ui/sound';
import { ORDER, defineOverlay } from '../overlay';
import { eventChoiceDetail, eventChoices, findEvent, leadsToFight, shownGains, viewGain } from './table/options';
import type { EventChoiceView } from './table/options';
import { Board, Coins, DetailNote, MoreHint, Sheet, useDigits, useNarrow, useReady } from './table/parts';
import './Event.css';

const LONG_PRESS_MS = 420;

interface ChoiceProps {
  c: EventChoiceView;
  index: number;
  /** 더 보기의 줄 (outcome 을 푼 것) */
  more: readonly string[];
  narrow: boolean;
  onChoose: (i: number) => void;
}

/**
 * 고를 말 하나. 더 보기(Tab · 패드 Y · 길게 누르기)를 누르고 있으면 그 말이 걸린 숫자가 아래에 붙는다.
 * 마우스는 가리킨 말에만, 키보드·패드는 초점이 간 말에 붙는다 (고르기 판의 패와 같다).
 * 고를 수 없는 말은 풍선(까닭)이 뜨므로 숫자도 그 풍선의 더 보기에 싣는다(종이 둘이 겹쳐 뜨지 않게).
 */
function Choice({ c, index, more, narrow, onChoose }: ChoiceProps) {
  const [hot, setHot] = useState(false);
  const [focused, setFocused] = useState(false);
  const press = useRef({ timer: 0, long: false });
  const open = c.ok && more.length > 0 && detailHeld.value && (hot || (focused && inputMode.value === 'keys'));

  useEffect(() => () => window.clearTimeout(press.current.timer), []);

  const endPress = (ev: PointerEvent): void => {
    window.clearTimeout(press.current.timer);
    if (ev.pointerType === 'touch') {
      setTouchDetail(false);
      setHot(false);
    }
  };
  const why = t(c.noCards ? 'table.event.noCards' : 'table.event.poor');
  const tip = c.ok ? null : tipProps({ name: c.label, desc: why, detail: more });

  return (
    <li class={open ? 'is-more' : undefined}>
      <button
        type="button"
        class={`ev__choice ${c.ok ? '' : 'is-poor'}`}
        aria-disabled={c.ok ? undefined : 'true'}
        aria-label={[c.label, c.hint, c.cost > 0 ? `${t('table.shop.purse')} ${c.cost}` : '', c.ok ? '' : why].filter(Boolean).join(', ')}
        onClick={() => {
          if (press.current.long) {
            press.current.long = false;
            return;
          }
          onChoose(index);
        }}
        {...(tip ?? {
          onPointerMove: (ev: PointerEvent) => {
            if (hot || !pointerMoved(ev)) return;
            noteHover(ev.currentTarget as Element, true);
            setHot(true);
          },
          onPointerLeave: (ev: PointerEvent) => {
            endPress(ev);
            noteHover(ev.currentTarget as Element, false);
            setHot(false);
          },
          onPointerDown: (ev: PointerEvent) => {
            press.current.long = false;
            if (ev.pointerType !== 'touch' || more.length === 0) return;
            setHot(true);
            window.clearTimeout(press.current.timer);
            press.current.timer = window.setTimeout(() => {
              press.current.long = true;
              setTouchDetail(true);
            }, LONG_PRESS_MS);
          },
          onPointerUp: endPress,
          onPointerCancel: endPress,
          onContextMenu: (ev: Event) => ev.preventDefault(),
        })}
        onFocus={(ev) => {
          setFocused(true);
          tip?.onFocus?.(ev);
        }}
        onBlur={(ev) => {
          setFocused(false);
          tip?.onBlur?.(ev);
        }}
      >
        {!narrow && <KeyCap code={`Digit${index + 1}`} size="sm" class="ev__key" />}
        <span class="ev__say">
          <strong>{c.label}</strong>
          {c.hint && <span class="ev__hint">{c.hint}</span>}
        </span>
        {c.cost > 0 && <Coins n={c.cost} class={`ev__cost ${c.ok ? '' : 'is-poor'}`} />}
      </button>
      {open && <DetailNote lines={more} class="ev__note" />}
    </li>
  );
}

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
  // 체력이 가득할 때 되찾은 「체력 +0」 같은, 바뀐 것 없는 숫자는 적지 않는다
  const gains = shownGains(o.gains);
  // 더 보기: 말마다 걸린 숫자 (story.md §0)
  const details = def ? def.choices.map((c) => eventChoiceDetail(c)) : [];
  const anyMore = resolved === null && details.some((d) => d.length > 0);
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
                <Choice key={i} c={c} index={i} more={details[i] ?? []} narrow={narrow} onChoose={choose} />
              ))}
            </ol>
          ) : (
            <div class="ev__after" aria-live="polite">
              {choices[resolved] && <p class="ev__chosen">{choices[resolved]!.label}</p>}
              {o.after && <p class="ev__afterline">{tx(o.after)}</p>}
              {gains.length > 0 && (
                <ul class="ev__gains">
                  {gains.map((g, i) => {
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

          {(canPass || resolved !== null || anyMore) && (
            <div class="tb-acts ev__acts">
              {resolved === null && <MoreHint show={anyMore} />}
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
