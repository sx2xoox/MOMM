/**
 * 길목 지도. 한 경의 길이 누런 종이 위에 먹으로 그어져 있다.
 *  - 길목은 갈래마다 다른 작은 도장으로 찍혀 있고, 길은 붓으로 그은 줄이다. 지나온 길은 굵고 진하다.
 *  - 지금 설 수 있는 길목만 누를 수 있고, 그것들이 숨 쉬듯 조금씩 부푼다. 밤손님 머리가 지금 선 곳에 놓인다.
 *  - 끝에는 우두머리가 그림자로만 서 있다. 경 이름은 오른쪽 판심에 세로로 선다.
 *  - 아래 띠는 지금의 구성. 칸마다 올리면 이름과 한 줄, 더 보기에서 자세한 줄.
 * 조작: 누르기 · 화살표로 옮기고 Enter · 1·2·3 으로 곧장 · 패드 방향과 A · 터치는 누르기(길게 누르면 풍선만).
 */
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { session } from '@/game/session';
import { hudTick, map, paused, phase } from '@/game/state';
import type { MapView } from '@/game/state';
import { tx } from '@/i18n';
import { t } from '@/i18n/ko';
import type { UiKey } from '@/i18n/ko';
import { baseAct } from '@/sim/run';
import { Biomes, Bosses, Characters, Enemies, Events } from '@/sim/registry';
import type { MapNode } from '@/sim/types';
import { IconCanvas, KeyCap, Meter, Paper, SubjectCanvas, VTitle, dialogOpen, tipProps } from '../../../components';
import type { TipContent } from '../../../components';
import { meta } from '../../../meta';
import { inputMode } from '../../../nav';
import { uiSound } from '../../../sound';
import { deckle, isNarrow } from '../../../theme';
import { mapHint, WishMarks } from '../coop/parts';
import { ORDER, defineOverlay } from '../overlay';
import { bossIdsOf, bossNodeName, brushPath, choiceOrder, layoutMap, linkState } from './night/logic';
import type { LinkState, MapAxis, Spot } from './night/logic';
import { BuildStrip, actName, calm, useFirstFocus, useSize } from './night/parts';
import './Map.css';

// ── 길목 도장의 그림 ─────────────────────────────────────────────────────────

const STROKE = { fill: 'none', stroke: 'currentColor', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;

/** 갈래마다 한 획짜리 그림. 24×24 칸, 먹색(currentColor) */
function NodeGlyph({ kind }: { kind: MapNode['kind'] }) {
  let body: JSX.Element;
  switch (kind) {
    case 'fight':
      // 닭 발자국: 앞으로 세 발가락, 뒤로 하나
      body = <path d="M12.2 14.6 6.3 5.6M12.2 14.6l-.3-10.4M12.2 14.6l5.6-8.7M12.2 14.6l.2 5.8" {...STROKE} stroke-width="2.5" />;
      break;
    case 'hunt':
      // 대장닭의 볏: 싸움터에서 대장닭 머리 위에 뜨는 표식과 같은 둥근 세 갈래 (뾰족한 왕관이 아니다)
      body = (
        <>
          <circle cx="8" cy="12.4" r="3" fill="currentColor" />
          <circle cx="12.1" cy="9.5" r="3.6" fill="currentColor" />
          <circle cx="16.2" cy="12.4" r="3" fill="currentColor" />
          <path d="M5 12.4h14.2v5H5Z" fill="currentColor" />
          <path d="M4.4 20.3c5.2-.5 10.4-.5 15.6 0" {...STROKE} stroke-width="2.1" />
        </>
      );
      break;
    case 'event':
      body = (
        <>
          <path d="M8.3 8.7c0-3 2-4.7 4.1-4.7 2.4 0 4 1.6 4 3.7 0 2.9-3.7 3.2-3.9 7" {...STROKE} stroke-width="2.5" />
          <circle cx="12.5" cy="19" r="1.75" fill="currentColor" />
        </>
      );
      break;
    case 'shop':
      // 엽전: 둥근 돈에 네모 구멍
      body = (
        <>
          <path d="M12.4 4.3c4.4.1 7.6 3.5 7.4 7.9-.2 4.3-3.6 7.5-7.9 7.4-4.3-.1-7.6-3.6-7.4-7.9.2-4.2 3.6-7.5 7.9-7.4Z" {...STROKE} stroke-width="2.3" />
          <path d="M9.7 9.6h4.8v4.8H9.6Z" {...STROKE} stroke-width="2" />
        </>
      );
      break;
    case 'rest':
      // 초가 한 채
      body = (
        <>
          <path d="M3.4 12.4c3.3-4.4 5.9-6.6 8.7-7.8 2.7 1.2 5.3 3.4 8.5 7.8" {...STROKE} stroke-width="2.4" />
          <path d="M6.4 11.6v7.9h11.3v-7.9" {...STROKE} stroke-width="2" />
          <path d="M10.9 19.5v-4.4h2.6v4.4" {...STROKE} stroke-width="1.8" />
        </>
      );
      break;
    case 'chest':
      // 귀를 묶은 보따리
      body = (
        <>
          <path d="M6.6 10.8c-2.4 2.7-2.6 8.7 5.6 8.7s8-6 5.6-8.7c-3.6-.9-7.5-.9-11.2 0Z" {...STROKE} stroke-width="2.2" />
          <path d="M9.6 10.4C8.1 7.5 8.6 5 10.4 6.4l1.8 2.4 1.7-2.4c1.8-1.4 2.4 1.1.8 4" {...STROKE} stroke-width="1.9" />
        </>
      );
      break;
    default:
      body = <circle cx="12" cy="12" r="5" fill="currentColor" />;
  }
  return (
    <svg class="rnode__glyph" viewBox="0 0 24 24" aria-hidden="true">
      {body}
    </svg>
  );
}

// ── 길목 하나 ────────────────────────────────────────────────────────────────

/** scout = 망루(특전) 단계: 1 이면 우두머리의 이름을, 2 면 사냥의 정예와 사건 이름까지 미리 보인다 */
function nodeName(n: MapNode, scout = 0): string {
  const kind = t(`night.map.kind.${n.kind}` as UiKey);
  if (n.kind === 'boss') return bossNodeName(n, scout, (id) => meta.hasSeen(id), kind);
  if (scout >= 2 && n.kind === 'hunt' && n.eliteId) {
    const elite = Enemies.find(n.eliteId);
    if (elite) return `${kind} · ${tx(elite.name)}`;
  }
  if (scout >= 2 && n.kind === 'event' && n.eventId) {
    const ev = Events.find(n.eventId);
    if (ev) return tx(ev.title);
  }
  if (n.kind === 'fight' && n.objective && n.objective !== 'purge') return `${kind} · ${t(`night.map.objective.${n.objective}` as UiKey)}`;
  return kind;
}

/** 끝 글자가 받침 있는 한글인가 (이름 뒤의 "다"/"이다"를 고른다: "초경의 문지기다", "이경의 주인이다") */
function endsInBatchim(word: string): boolean {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code < 11172 && code % 28 !== 0;
}

function nodeLine(n: MapNode): string {
  if (n.kind === 'boss') {
    if (bossIdsOf(n).length > 1) return t('night.map.line.bossPair');
    const def = n.bossId ? Bosses.find(n.bossId) : undefined;
    if (!def) return t('night.map.line.boss');
    const title = tx(def.title);
    return t(endsInBatchim(title) ? 'night.map.line.bossTitleC' : 'night.map.line.bossTitle', { title });
  }
  if (n.kind === 'fight') return t(`night.map.line.${n.objective === 'survive' || n.objective === 'silence' ? n.objective : 'purge'}` as UiKey);
  return t(`night.map.line.${n.kind}` as UiKey);
}

type NodeState = 'open' | 'walked' | 'here' | 'ahead' | 'behind';

function nodeState(n: MapNode, m: MapView): NodeState {
  if (n.id === m.at) return 'here';
  if (m.choices.includes(n.id)) return 'open';
  if (n.visited) return 'walked';
  const here = m.at >= 0 ? m.nodes[m.at] : undefined;
  return n.col > (here ? here.col : -1) ? 'ahead' : 'behind';
}

/** 터치로 길게 누른 것은 풍선을 읽으려던 것이다 — 손을 떼도 고르지 않는다 */
const LONG_PRESS_MS = 380;

/** 풍선 손잡이와 이 덧판의 손잡이를 함께 단다 */
function withTip(tip: TipContent, own: { enter: () => void; leave: () => void }) {
  const h = tipProps(tip);
  return {
    ...h,
    // 길 밝히기는 올라오면 바로 (풍선은 tipProps 가 손이 움직인 뒤에 띄운다)
    onPointerEnter() {
      own.enter();
    },
    onPointerLeave(ev: PointerEvent) {
      h.onPointerLeave?.(ev);
      own.leave();
    },
    onFocus(ev: FocusEvent) {
      h.onFocus?.(ev);
      own.enter();
    },
    onBlur(ev: FocusEvent) {
      h.onBlur?.(ev);
      own.leave();
    },
  };
}

// ── 지도 ─────────────────────────────────────────────────────────────────────

interface Link {
  key: string;
  d: string;
  state: LinkState;
  to: number;
}

function MapChart({ m, axis }: { m: MapView; axis: MapAxis }) {
  const ref = useRef<HTMLDivElement>(null);
  const { w, h } = useSize(ref);
  const [hot, setHot] = useState<number | null>(null);
  const pressAt = useRef(0);
  const charId = hudTick.value?.build.charId ?? '';

  const lay = useMemo(() => (w > 0 && h > 0 ? layoutMap(m.nodes, w, h, axis, Math.min(w, h) * 0.1) : null), [m.nodes, w, h, axis]);
  const stamp = lay ? Math.round(Math.max(30, Math.min(54, lay.step * 0.46))) : 40;

  const links = useMemo((): Link[] => {
    if (!lay) return [];
    const out: Link[] = [];
    const trim = (a: Spot, b: Spot, ra: number, rb: number): [Spot, Spot] => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      return [
        { x: a.x + (dx / len) * ra, y: a.y + (dy / len) * ra },
        { x: b.x - (dx / len) * rb, y: b.y - (dy / len) * rb },
      ];
    };
    const width = (s: LinkState): number => Math.max(3, Math.min(12, lay.step * (s === 'walked' ? 0.12 : s === 'open' ? 0.085 : 0.06)));
    const r = stamp * 0.62;
    const rBoss = stamp * 1.05;
    for (const n of m.nodes) {
      if (n.col !== 0) continue;
      const state = linkState(null, n, m.at, m.nodes);
      const [a, b] = trim(lay.start, lay.spots.get(n.id)!, stamp * 0.55, r);
      out.push({ key: `s-${n.id}`, d: brushPath(a, b, width(state), n.id + 101), state, to: n.id });
    }
    for (const n of m.nodes) {
      for (const id of n.next) {
        const to = m.nodes[id];
        if (!to) continue;
        const state = linkState(n, to, m.at, m.nodes);
        const [a, b] = trim(lay.spots.get(n.id)!, lay.spots.get(id)!, n.kind === 'boss' ? rBoss : r, to.kind === 'boss' ? rBoss : r);
        out.push({ key: `${n.id}-${id}`, d: brushPath(a, b, width(state), n.id * 31 + id), state, to: id });
      }
    }
    const rank: Record<LinkState, number> = { behind: 0, ahead: 1, open: 2, walked: 3 };
    return out.sort((x, y) => rank[x.state] - rank[y.state]);
  }, [lay, m.nodes, m.at, stamp]);

  const pick = (id: number): void => {
    if (!m.choices.includes(id)) return;
    uiSound('stamp');
    session.pickNode(id);
  };

  const order = choiceOrder(m.nodes, m.choices);
  const tokenAt = m.at >= 0 ? lay?.spots.get(m.at) : lay?.start;

  return (
    <div class={`rmap__chart rmap__chart--${axis} ${calm() ? 'is-calm' : ''}`} ref={ref} style={{ '--stamp': `${stamp}px` }}>
      {lay && (
        <>
          <svg class="rmap__ink" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
            {links.map((l) => (
              <path key={l.key} d={l.d} class={`rlink rlink--${l.state} ${l.state === 'open' && hot === l.to ? 'is-hot' : ''}`} />
            ))}
          </svg>

          <span
            class="rmap__start"
            style={{ left: `${lay.start.x}px`, top: `${lay.start.y}px` }}
            {...tipProps({ name: t('night.map.start'), desc: t('night.map.startLine') })}
          >
            <IconCanvas icon={{ motif: 'den' }} fill={0.95} />
          </span>

          {m.nodes.map((n) => {
            const spot = lay.spots.get(n.id)!;
            const state = nodeState(n, m);
            const open = state === 'open';
            const tip: TipContent = { name: nodeName(n, m.scout), desc: nodeLine(n) };
            const num = order.indexOf(n.id);
            const style = { left: `${spot.x}px`, top: `${spot.y}px`, '--clip': deckle(n.id * 13 + 7, 1.6, 6) };
            const cls = `rnode rnode--${n.kind} is-${state} ${hot === n.id ? 'is-hot' : ''}`;
            const face =
              n.kind === 'boss' ? (
                // 우두머리 둘: 둘째가 첫째 뒤 어깨 너머로 보인다
                <span class={`rnode__boss ${bossIdsOf(n).length > 1 ? 'is-pair' : ''}`}>
                  {bossIdsOf(n)
                    .slice()
                    .reverse()
                    .map((id) => (
                      <SubjectCanvas key={id} subject={{ kind: 'boss', id }} class={(m.scout ?? 0) >= 1 ? 'rnode__seen' : 'rnode__shade'} />
                    ))}
                </span>
              ) : (
                <span class="rnode__stamp">
                  <NodeGlyph kind={n.kind} />
                </span>
              );
            if (!open) {
              return (
                <span key={n.id} class={cls} style={style} {...tipProps(tip)}>
                  {face}
                </span>
              );
            }
            return (
              <button
                key={n.id}
                type="button"
                class={cls}
                style={style}
                aria-label={`${tip.name}. ${tip.desc}`}
                data-node={n.id}
                data-nav-default={num === 0 ? '' : undefined}
                onPointerDown={(ev) => {
                  pressAt.current = ev.pointerType === 'touch' ? performance.now() : 0;
                }}
                onClick={() => {
                  if (pressAt.current > 0 && performance.now() - pressAt.current > LONG_PRESS_MS) return;
                  pick(n.id);
                }}
                {...withTip(tip, { enter: () => setHot(n.id), leave: () => setHot((v) => (v === n.id ? null : v)) })}
              >
                {face}
                {num >= 0 && num < 9 && inputMode.value === 'keys' && <KeyCap code={`Digit${num + 1}`} size="sm" class="rnode__key" />}
              </button>
            );
          })}

          {/* 함께하기: 동무가 바라는 길목 */}
          <WishMarks spot={(id) => lay.spots.get(id)} stamp={stamp} />

          {tokenAt && charId && (
            <span class={`rmap__token ${m.at < 0 ? 'rmap__token--start' : ''}`} style={{ left: `${tokenAt.x}px`, top: `${tokenAt.y}px` }} aria-label={t('night.map.here')} role="img">
              <IconCanvas icon={{ motif: charId }} fill={0.96} />
            </span>
          )}
        </>
      )}
    </div>
  );
}

/** 장부 머리: 체력 · 엽전 · 낟알 · 지나온 길목 · (깊이와 방식) */
function Purse({ m }: { m: MapView }) {
  const hud = hudTick.value;
  if (!hud) return <div class="rmap__purse" />;
  return (
    <ul class="rmap__purse">
      <li class="rmap__hp" tabIndex={0} {...tipProps({ name: t('night.pause.hp'), desc: t('night.pause.hpTip') })}>
        <span class="rmap__k">{t('night.pause.hp')}</span>
        <b class="num">
          {hud.hp}
          <small>/{hud.maxHp}</small>
        </b>
        <Meter value={hud.hp} max={hud.maxHp} size="sm" label={t('night.pause.hp')} class="rmap__hpbar" />
      </li>
      <li tabIndex={0} {...tipProps({ name: t('gloss.coin.word'), desc: t('gloss.coin.line') })}>
        <span class="rmap__icon">
          <IconCanvas icon={{ motif: 'coin' }} fill={1} />
        </span>
        <b class="num">{hud.coins}</b>
      </li>
      <li tabIndex={0} {...tipProps({ name: t('gloss.grain.word'), desc: t('gloss.grain.line') })}>
        <span class="rmap__icon">
          <IconCanvas icon={{ motif: 'grain' }} fill={1} />
        </span>
        <b>{t('night.map.level', { n: hud.level })}</b>
      </li>
      <li class="rmap__steps">{t('night.map.steps', { n: m.steps })}</li>
      {(m.depth > 0 || m.mode === 'endless' || m.mode === 'daily') && (
        <li class="rmap__terms">
          {m.mode === 'endless' && <span>{t('night.results.mode.endless')}</span>}
          {m.mode === 'daily' && <span>{t('night.results.mode.daily')}</span>}
          {m.depth > 0 && <span>{t('night.map.depth', { n: m.depth })}</span>}
        </li>
      )}
    </ul>
  );
}

function MapOverlay() {
  const m = map.value!;
  const hud = hudTick.value;
  const root = useRef<HTMLElement>(null);
  const [narrow, setNarrow] = useState(() => isNarrow(window.innerWidth, window.innerHeight));
  useEffect(() => {
    const on = (): void => setNarrow(isNarrow(window.innerWidth, window.innerHeight));
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  useFirstFocus(root, `${m.act}:${m.at}`);

  // 1·2·3… 으로 곧장 고른다 (위에서부터)
  useEffect(() => {
    const onKey = (ev: KeyboardEvent): void => {
      if (ev.repeat || ev.altKey || ev.ctrlKey || ev.metaKey || ev.defaultPrevented) return;
      if (paused.peek() || dialogOpen()) return;
      const hit = /^(?:Digit|Numpad)([1-9])$/.exec(ev.code);
      if (!hit) return;
      const cur = map.peek();
      if (!cur) return;
      const id = choiceOrder(cur.nodes, cur.choices)[Number(hit[1]) - 1];
      if (id === undefined) return;
      ev.preventDefault();
      uiSound('stamp');
      session.pickNode(id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const biome = Biomes.find(m.biomeId);
  const lap = m.act > 5;
  // 경 이름표 아래 한 줄: 그 경(biome)이 line 을 들고 있으면 그것, 아니면 경마다 정해 둔 줄 (끝없는 밤의 돌아온 경은 따로)
  const epigraph = !lap && biome?.line ? tx(biome.line) : t(lap ? 'night.map.act.lap' : (`night.map.act.a${baseAct(m.act)}` as UiKey));
  const charName = hud ? tx(Characters.find(hud.build.charId)?.name) : '';

  return (
    <section class="rmap" data-surface="paper" ref={root} aria-label={t('night.map.label')}>
      <Paper class="rmap__sheet" seed={21} lift={3} rough={1.8} step={44}>
        <div class="rmap__frame">
          <header class="rmap__bar">
            <Purse m={m} />
          </header>
          <div class="rmap__body">
            <main class="rmap__field">
              <p class="rmap__epigraph">{epigraph}</p>
              <MapChart m={m} axis={narrow ? 'up' : 'across'} />
              <p class="rmap__hint" aria-live="polite">
                {mapHint() ?? t('night.map.pick')}
              </p>
            </main>
            <aside class="rmap__spine">
              <VTitle text={actName(m.act)} sub={biome ? tx(biome.place) : undefined} size="lg" />
            </aside>
          </div>
          {hud && (
            <footer class="rmap__build" aria-label={charName}>
              <BuildStrip build={hud.build} />
            </footer>
          )}
        </div>
      </Paper>
    </section>
  );
}

defineOverlay({
  id: 'map',
  order: ORDER.map,
  when: () => phase.value === 'map' && map.value !== null,
  Component: MapOverlay,
});
