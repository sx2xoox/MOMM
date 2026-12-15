import { useEffect, useRef, useState } from 'preact/hooks';
import { tx } from '@/i18n';
import { t } from '@/i18n/ko';
import { MetaUpgrades } from '@/sim/registry';
import type { MetaUpgradeDef } from '@/sim/types';
import { Button, Glyph, IconTile, Meter, Rich, Seal, askConfirm, toast } from '../../components';
import { comma } from '../../logic/codex';
import { boardOf, defaultPick, linkPath, scrollToShow } from '../../logic/home';
import { meta } from '../../meta';

/** 살림판의 한 칸 크기(rem). 이음줄이 같은 수로 그려진다 */
const CELL_W = 5.6;
const CELL_H = 7;
/** 칸 안에서 그림 가운데까지의 높이(rem) */
const TILE_MID = 2.25;

/**
 * 살림: 깃털과 황금알로 굴을 불린다. 판에서 하나를 고르면 오른쪽 쪽지에 값이 적히고, 인장을 찍으면 들인다.
 */
export function Home() {
  const save = meta.save.value;
  const defs = MetaUpgrades.all();
  const account = meta.accountInfo();
  const [picked, setPicked] = useState<string | null>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const board = boardOf(defs);
  // 처음 펼 칸은 판을 읽는 차례로 (등록 순서로 고르면 새 굴에서 가운데 줄의 잠긴 칸이 열린다)
  const first = defaultPick(board, picked, (id) => meta.canBuyUpgrade(id));
  const firstId = first?.id;

  // 고른 칸이 판 밖에 있으면 판만 보이는 데까지 민다 (처음 펼 때, 좁은 화면에서). 바깥 틀은 움직이지 않는다
  useEffect(() => {
    const view = boardRef.current;
    const cell = view?.querySelector<HTMLElement>('.home__cell.is-picked');
    if (!view || !cell) return;
    const to = scrollToShow(view.getBoundingClientRect(), cell.getBoundingClientRect(), { x: view.scrollLeft, y: view.scrollTop });
    if (to.x !== view.scrollLeft || to.y !== view.scrollTop) view.scrollTo({ left: to.x, top: to.y });
  }, [firstId]);

  if (defs.length === 0 || !first) return <p class="page-empty">{t('home.empty')}</p>;

  const chosen = first;

  const rank = (d: MetaUpgradeDef): number => meta.upgradeRank(d.id);
  const reqMet = (d: MetaUpgradeDef): boolean => !d.requires || meta.upgradeRank(d.requires.id) >= d.requires.rank;

  const buy = (d: MetaUpgradeDef): void => {
    if (meta.buyUpgrade(d.id)) toast(t('home.bought', { name: tx(d.name) }));
  };
  const refund = async (): Promise<void> => {
    const ok = await askConfirm({ title: t('home.refundTitle'), body: t('home.refundBody'), confirm: t('home.refundYes') });
    if (!ok) return;
    meta.refundUpgrades();
    toast(t('home.refunded'));
  };

  const cRank = rank(chosen);
  const cost = meta.upgradeCost(chosen.id);
  const can = meta.canBuyUpgrade(chosen.id);
  const req = chosen.requires ? MetaUpgrades.find(chosen.requires.id) : undefined;
  const why =
    cost === null
      ? t('home.maxed')
      : !reqMet(chosen) && req && chosen.requires
        ? t('home.needFirst', { name: tx(req.name), n: chosen.requires.rank })
        : !can
          ? t(chosen.currency === 'eggs' ? 'home.poorEggs' : 'home.poorFeathers')
          : null;
  const anyOwned = Object.keys(save.upgrades).length > 0;

  return (
    <div class="home">
      <header class="home__eye">
        <span class="home__eyelv">
          {t('res.account')} <b class="num">{account.level}</b>
        </span>
        <Meter value={account.into} max={account.need} tone="jade" label={t('home.accountLevel', { n: account.level })} />
        <span class="home__eyenext">
          <i>{t('home.accountNext')}</i>
          {meta.accountNextPerk()}
        </span>
      </header>

      <div class="home__board scroll xscroll" role="group" aria-label={t('home.boardLabel')} ref={boardRef}>
        <div class="home__grid" style={{ width: `${board.cols * CELL_W}rem`, height: `${board.rows * CELL_H}rem` }}>
          <svg class="home__links" viewBox={`0 0 ${board.cols * CELL_W} ${board.rows * CELL_H}`} preserveAspectRatio="none" aria-hidden="true">
            {board.links.map((l) => (
              <path key={`${l.fromId}>${l.toId}`} d={linkPath(l, CELL_W, CELL_H, TILE_MID)} class={meta.upgradeRank(l.fromId) >= l.rank ? 'is-open' : ''} />
            ))}
          </svg>
          {board.cells.map(({ def, col, row }) => {
            const r = rank(def);
            const name = tx(def.name);
            return (
              <div
                key={def.id}
                class={`home__cell ${def.id === chosen.id ? 'is-picked' : ''}`}
                style={{ left: `${col * CELL_W}rem`, top: `${row * CELL_H}rem`, width: `${CELL_W}rem`, height: `${CELL_H}rem` }}
              >
                <IconTile
                  icon={def.icon}
                  label={name}
                  pips={{ value: r, max: def.maxRank }}
                  selected={def.id === chosen.id}
                  locked={!reqMet(def)}
                  dim={r < def.maxRank && !meta.canBuyUpgrade(def.id)}
                  full={r >= def.maxRank}
                  onPress={() => setPicked(def.id)}
                  tip={{ name, desc: tx(def.desc), detail: (def.detail ?? []).map((l) => tx(l)) }}
                  autoFocus={def.id === chosen.id}
                />
                <span class="home__name" aria-hidden="true">
                  {name}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <aside class="home__slip" aria-live="polite">
        <div class="home__sliphead">
          <IconTile icon={chosen.icon} size="lg" label={tx(chosen.name)} />
          <div>
            <h3>{tx(chosen.name)}</h3>
            <p class="home__rank num">{t('home.rankOf', { a: cRank, b: chosen.maxRank })}</p>
          </div>
        </div>
        <p class="home__desc">
          <Rich text={tx(chosen.desc)} />
        </p>
        <div class="home__buy">
          {cost !== null && (
            <p class={`home__cost num ${can ? '' : 'is-short'}`} aria-label={`${t(chosen.currency === 'eggs' ? 'res.eggs' : 'res.feathers')} ${comma(cost)}`}>
              <Glyph name={chosen.currency === 'eggs' ? 'egg' : 'feather'} />
              {comma(cost)}
            </p>
          )}
          {why && <p class="home__why">{why}</p>}
          {cost !== null && <Seal label={t('home.buy')} size="md" disabled={!can} onPress={() => buy(chosen)} key={`${chosen.id}:${cRank}`} />}
        </div>
        {anyOwned && (
          <Button variant="quiet" onPress={() => void refund()} class="home__refund">
            {t('home.refund')}
          </Button>
        )}
      </aside>
    </div>
  );
}
