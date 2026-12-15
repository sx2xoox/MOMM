/**
 * 장터: 패 셋과 올리기 하나가 값과 함께 깔리고, 아래에 늘 있는 일(홍시 · 패 버리기 · 다시 깔기)이 선다.
 * 누르면 바로 산다(숫자 키도). 못 사는 것은 흐리고 까닭이 풍선에 적힌다. 산 것에는 "샀다" 인장이 찍힌다.
 * 패 버리기는 쥔 패를 펼쳐 한 장을 고르고 "버린다"를 눌러야 끝난다(되돌릴 수 없는 일이라 두 번 누른다).
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { session } from '@/game/session';
import { hudTick, offer, offerKey, phase } from '@/game/state';
import { tx } from '@/i18n';
import { t } from '@/i18n/ko';
import { Cards } from '@/sim/registry';
import type { Offer, ShopItem } from '@/sim/types';
import { Button, HwatuCard, IconTile, Meter, Paper, Seal } from '@/ui/components';
import type { TipContent } from '@/ui/components';
import { tipProps } from '@/ui/components';
import { focusFirst, pushBack } from '@/ui/nav';
import { uiSound } from '@/ui/sound';
import { ORDER, defineOverlay } from '../overlay';
import { blockLine, buyBlock, isService, viewOption } from './table/options';
import type { BuyBlock, Wallet } from './table/options';
import { Board, Coins, MoreHint, Pick, Sheet, covered, useCalm, useDigits, useNarrow, useReady } from './table/parts';
import './Shop.css';

type ShopOffer = Extract<Offer, { kind: 'shop' }>;

function Shop() {
  const o = offer.value;
  if (o === null || o.kind !== 'shop') return null;
  return <Stall key={offerKey.value} o={o} />;
}

function wallet(): Wallet {
  const h = hudTick.value;
  if (!h) return { coins: 0, hp: 0, maxHp: 0, cards: 0 };
  return { coins: h.coins, hp: h.hp, maxHp: h.maxHp, cards: h.build.cards.length };
}

function Stall({ o }: { o: ShopOffer }) {
  const narrow = useNarrow();
  const calm = useCalm();
  const w = wallet();
  const ready = useReady(o.items.map((it) => `${it.option.kind}:${it.option.id}`).join('|'));
  const [picking, setPicking] = useState<number | null>(null);

  const goods = o.items.map((item, index) => ({ item, index })).filter((x) => !isService(x.item));
  const services = o.items.map((item, index) => ({ item, index })).filter((x) => isService(x.item));

  const buy = (index: number): void => {
    const item = o.items[index];
    if (!item || !ready()) return;
    const block = buyBlock(item, w);
    if (block !== null) {
      uiSound('deny');
      return;
    }
    if (item.option.kind === 'removeCard') {
      setPicking(index);
      return;
    }
    if (session.buy(index)) uiSound('stamp');
    else uiSound('deny');
  };
  useDigits((i) => {
    const g = goods[i];
    if (g) buy(g.index);
  }, picking === null);

  const reroll = (): void => {
    if (!ready() || w.coins < o.rerollPrice) {
      uiSound('deny');
      return;
    }
    if (session.reroll()) uiSound('page');
    else uiSound('deny');
  };

  const leave = (): void => {
    if (ready()) session.leaveOffer();
  };

  const views = goods.map((g) => viewOption(g.item.option));
  return (
    <Board tone="night" label={t('table.shop.title')}>
      <Sheet title={t('table.shop.title')} sub={t('table.shop.sub')} seed={23} class="shop">
        <Purse w={w} interest={interestOf(o)} />
        <div class="tb-row shop__goods" role="group">
          {goods.length === 0 && <p class="shop__bare">{t('table.shop.bare')}</p>}
          {goods.map((g, i) => {
            const v = views[i]!;
            const block = buyBlock(g.item, w);
            const sold = block === 'sold';
            return (
              <Pick
                key={`${i}:${v.key}`}
                view={v}
                index={i}
                layout={narrow ? 'row' : 'lg'}
                tilt={!narrow}
                onPress={() => buy(g.index)}
                disabled={block !== null}
                dim={block !== null}
                digit={!narrow && !sold}
                stamp={!calm}
                extraLabel={sold ? t('table.shop.sold') : block ? blockLine(block) : t('table.shop.purse') + ' ' + g.item.price}
                footer={sold ? null : <Price item={g.item} block={block} />}
                over={sold ? <SoldSeal calm={calm} /> : null}
              />
            );
          })}
        </div>
        <ul class="shop__services">
          {services.map((s) => (
            <li key={s.index}>
              <Service item={s.item} block={buyBlock(s.item, w)} onPress={() => buy(s.index)} calm={calm} />
            </li>
          ))}
          <li>
            <Service
              item={{ option: { kind: 'reroll', id: 'reroll', level: 1 }, price: o.rerollPrice, sold: false }}
              block={w.coins < o.rerollPrice ? 'poor' : null}
              onPress={reroll}
              calm={calm}
            />
          </li>
        </ul>
        <div class="tb-acts shop__acts">
          <MoreHint show={views.some((v) => v.detail.length > 0)} />
          <span class="tb-acts__gap" />
          <Button variant="primary" sealSize="md" onPress={leave}>
            {t('table.shop.leave')}
          </Button>
        </div>
      </Sheet>
      {picking !== null && (
        <Discard
          price={o.items[picking]?.price ?? 0}
          onClose={() => setPicking(null)}
          onDrop={(cardId) => {
            if (session.buy(picking, cardId)) {
              uiSound('stamp');
              setPicking(null);
              return true;
            }
            uiSound('deny');
            return false;
          }}
        />
      )}
    </Board>
  );
}

/** 장에 들며 붙은 곗돈 (특전 interest. 판 진행 층이 shop Offer.gains 에 적어 준다) */
function interestOf(o: ShopOffer): number {
  let n = 0;
  for (const g of o.gains ?? []) if (g.type === 'coins') n += g.n;
  return n;
}

/** 가진 엽전과 체력 (홍시를 살지 정할 때 본다) */
function Purse({ w, interest = 0 }: { w: Wallet; interest?: number }) {
  return (
    <div class="tb-status shop__purse">
      <span class="tb-status__gain">
        <span class="shop__k">{t('table.shop.purse')}</span>
        <Coins n={w.coins} />
      </span>
      {interest > 0 && <span class="tb-status__gain">{t('table.shop.interest', { n: interest })}</span>}
      <span class="tb-status__gain shop__hp">
        <span class="shop__k">{t('table.shop.hp')}</span>
        <Meter value={w.hp} max={w.maxHp} tone="jade" size="sm" label={t('table.shop.hp')} class="shop__meter" />
        <b class="num">
          {Math.ceil(w.hp)}/{Math.ceil(w.maxHp)}
        </b>
      </span>
    </div>
  );
}

function Price({ item, block }: { item: ShopItem; block: BuyBlock }) {
  return <Coins n={item.price} class={`shop__price ${block === 'poor' ? 'is-poor' : ''}`} />;
}

function SoldSeal({ calm }: { calm: boolean }) {
  return (
    <span class="shop__sold" aria-hidden="true">
      <Seal label={t('table.shop.sold')} size="md" cut="line" tilt={-12} stampIn={!calm} />
    </span>
  );
}

/** 늘 있는 일 하나: 도장 칸 + 이름과 한 줄 + 값 */
function Service({ item, block, onPress, calm }: { item: ShopItem; block: BuyBlock; onPress: () => void; calm: boolean }) {
  const v = viewOption(item.option);
  const sold = block === 'sold';
  const tip: TipContent | null = block !== null && !sold ? { name: v.name, desc: blockLine(block) } : null;
  return (
    <button
      type="button"
      class={`shop__svc ${block !== null ? 'is-dim' : ''}`}
      aria-label={[v.name, v.line, sold ? t('table.shop.sold') : block ? blockLine(block) : `${t('table.shop.purse')} ${item.price}`].join(', ')}
      aria-disabled={block !== null ? 'true' : undefined}
      onClick={onPress}
      {...tipProps(tip)}
    >
      <IconTile icon={v.icon} size="md" label={v.name} class="tb-tile shop__svcicon" />
      <span class="shop__svctext">
        <strong>{v.name}</strong>
        <span>{v.line}</span>
      </span>
      {sold ? (
        <Seal label={t('table.shop.sold')} size="xs" cut="line" tilt={-8} stampIn={!calm} class="shop__svcsold" />
      ) : (
        <Price item={item} block={block} />
      )}
    </button>
  );
}

/** 패 버리기: 쥔 패를 펼쳐 한 장을 고른다 */
function Discard({ price, onClose, onDrop }: { price: number; onClose: () => void; onDrop: (cardId: string) => boolean }) {
  const narrow = useNarrow();
  const cards = hudTick.value?.build.cards ?? [];
  const [chosen, setChosen] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const ready = useReady('discard');

  useEffect(() => pushBack(onClose), [onClose]);
  useEffect(() => {
    focusFirst(ref.current);
  }, []);

  const drop = (): void => {
    if (chosen === null || !ready() || covered()) {
      uiSound('deny');
      return;
    }
    onDrop(chosen);
  };

  return (
    <div class="shop__discard" data-nav-scope="modal" ref={ref} role="dialog" aria-modal="true" aria-label={t('table.shop.pick')}>
      <Paper class="tb-sheet shop__discardsheet" tone="lit" lift={3} seed={29} step={30}>
        <div class="shop__discardbody" data-surface="paper">
          <h3 class="shop__discardtitle">{t('table.shop.pick')}</h3>
          <ul class={`shop__hand ${narrow ? 'is-narrow' : ''}`}>
            {cards.map((c) => {
              const def = Cards.find(c.id);
              if (!def) return null;
              const name = tx(def.name);
              return (
                <li key={c.id}>
                  <HwatuCard
                    card={def}
                    size={narrow ? 'sm' : 'md'}
                    stacks={c.stacks}
                    selected={chosen === c.id}
                    onPress={() => setChosen(c.id)}
                    tip={{ name, desc: tx(def.desc), detail: (def.detail ?? []).map((l) => tx(l)) }}
                    autoFocus={chosen === c.id}
                  />
                </li>
              );
            })}
          </ul>
          <div class="tb-acts shop__discardacts">
            <Button variant="quiet" onPress={onClose}>
              {t('table.shop.keep')}
            </Button>
            <span class="tb-acts__gap" />
            <Coins n={price} class="shop__price" />
            <Button variant="primary" sealSize="sm" disabled={chosen === null} onPress={drop}>
              {t('table.shop.drop')}
            </Button>
          </div>
        </div>
      </Paper>
    </div>
  );
}

defineOverlay({ id: 'shop', order: ORDER.table, when: () => phase.value === 'offer' && offer.value?.kind === 'shop', Component: Shop });
