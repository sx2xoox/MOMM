/**
 * 판의 끝. 졌으면 새벽빛이 화면을 덮고 "날이 밝았다.", 지켰으면 밤빛 그대로 "밤을 지켰다.".
 *  - 제목은 오른쪽에 세로로, 옆에 마른 한 줄(지난번과 같은 줄은 피한다).
 *  - 종이 한 장에 두 쪽: 이번 밤(닿은 곳 · 걸린 시간 · 잡은 닭 · 쓰러뜨린 우두머리 · 낟알, 들고 간 것)
 *    과 굴에 든 것(깃털이 세어지고 · 황금알 · 밤눈 막대가 차고 · 새로 얻은 것이 도장으로 하나씩 찍힌다).
 *  - 다시(인장) · 굴로.
 *  - 판 끝의 이야기 토막이 위에 떠 있으면 그동안 세기를 미룬다.
 * 조작: 아무 키 · 누르기 · Esc 로 세는 것을 건너뛴다(다 보인 뒤에야 단추가 먹는다). 화살표·패드로 옮기고 Enter·A.
 */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { session } from '@/game/session';
import { results, story } from '@/game/state';
import type { ResultsView } from '@/game/state';
import { tx } from '@/i18n';
import { t } from '@/i18n/ko';
import type { UiKey } from '@/i18n/ko';
import { Achievements, Biomes, Bosses, Cards, Characters, Enemies, Lores, MetaUpgrades, Mutators, Sets, Skills, Weapons } from '@/sim/registry';
import type { LText } from '@/sim/types';
import { Button, IconCanvas, Meter, Paper, Seal, VTitle, dialogOpen, tipProps } from '../../../components';
import type { TipContent } from '../../../components';
import { accountTip } from '../../../accountTip';
import { comma } from '../../../logic/codex';
import { pushBack } from '../../../nav';
import { uiSound } from '../../../sound';
import { TeamTally, inCoop, toLobby } from '../coop/parts';
import { ORDER, defineOverlay } from '../overlay';
import { accountLegs, clock, countAt, depthOpenedTip, legAt, lineFor, resultsTimeline } from './night/logic';
import type { LineMemory } from './night/logic';
import { BuildStrip, actName, advanceKey, buildOfResult, calm, useArmed, useFirstFocus } from './night/parts';
import './Results.css';

/** 지난번에 보인 마른 줄과 그 판 (다음 판에는 같은 줄을 빼고, 같은 판의 결과를 다시 열면 같은 줄) */
let lastLine: LineMemory | null = null;

/**
 * 좁은 화면에서 장이 넘치면 방금 찍힌 도장이 보이도록 장만 내린다.
 * 아래에 붙은 단추 줄에 가리지 않게 그 높이만큼 더 내리고, 바깥 층은 건드리지 않는다.
 */
function follow(el: Element | undefined): void {
  const frame = el?.closest<HTMLElement>('.rres__frame');
  if (!el || !frame || frame.scrollHeight <= frame.clientHeight) return;
  const acts = frame.querySelector<HTMLElement>('.rres__acts');
  const floor = frame.getBoundingClientRect().bottom - (acts?.offsetHeight ?? 0);
  const over = el.getBoundingClientRect().bottom - floor;
  if (over > 0) frame.scrollTo({ top: frame.scrollTop + over + 8, behavior: calm() ? 'auto' : 'smooth' });
}

interface Stamp {
  key: string;
  seal: string;
  text: string;
  tip: TipContent;
}

interface Named {
  name: LText;
  desc?: LText;
}

/** 새로 풀린 것의 이름: 어느 갈래의 것이든 */
function unlockOf(id: string): Named | undefined {
  return (Characters.find(id) ??
    Weapons.find(id) ??
    Skills.find(id) ??
    Cards.find(id) ??
    Sets.find(id) ??
    Mutators.find(id) ??
    MetaUpgrades.find(id) ??
    Biomes.find(id) ??
    Bosses.find(id)) as Named | undefined;
}

function stampsOf(r: ResultsView): Stamp[] {
  const w = r.rewards;
  const out: Stamp[] = [];
  for (const id of w.firstKills ?? []) {
    const b = Bosses.find(id);
    if (!b) continue;
    out.push({ key: `k:${id}`, seal: t('night.results.seal.first'), text: tx(b.name), tip: { name: tx(b.name), desc: t('night.results.firstKill') } });
  }
  for (const id of w.achievements) {
    const a = Achievements.find(id);
    if (!a) continue;
    out.push({ key: `a:${id}`, seal: t('night.results.seal.feat'), text: tx(a.name), tip: { name: tx(a.name), desc: tx(a.desc) } });
  }
  for (const id of w.unlocks) {
    const u = unlockOf(id);
    if (!u) continue;
    out.push({ key: `u:${id}`, seal: t('night.results.seal.fresh'), text: tx(u.name), tip: { name: tx(u.name), desc: u.desc ? tx(u.desc) : t('night.results.fresh') } });
  }
  for (const id of w.lore) {
    const l = Lores.find(id);
    if (!l) continue;
    out.push({ key: `l:${id}`, seal: t('night.results.seal.lore'), text: tx(l.title), tip: { name: tx(l.title), desc: t('night.results.loreOpen') } });
  }
  if (w.masteryAfter > w.masteryBefore) {
    const c = Characters.find(r.result.build.charId);
    const name = c ? tx(c.name) : '';
    const text = t('night.results.mastery', { name, n: w.masteryAfter });
    out.push({ key: 'm', seal: t('night.results.seal.mastery'), text, tip: { name: text, desc: t('depart.mastery', { n: w.masteryAfter }) } });
  }
  if (w.depthOpened !== undefined) {
    const text = t('night.results.depth', { n: w.depthOpened });
    out.push({ key: 'd', seal: t('night.results.seal.depth'), text, tip: depthOpenedTip(w.depthOpened) });
  }
  return out;
}

/** 이 덧판이 뜬 뒤 흐른 시간(ms). hold 동안은 멈추고, done 이면 끝까지 간 것으로 친다 */
function useClock(hold: boolean, end: number): [number, () => void] {
  const [ms, setMs] = useState(0);
  const [done, setDone] = useState(false);
  const spent = useRef(0);
  useEffect(() => {
    if (hold || done) return;
    const start = performance.now() - spent.current;
    let raf = 0;
    const tick = (): void => {
      const e = performance.now() - start;
      spent.current = e;
      setMs(e);
      if (e < end) raf = requestAnimationFrame(tick);
      else setDone(true);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [hold, done, end]);
  return [done ? Infinity : ms, () => setDone(true)];
}

function ResultsOverlay() {
  const r = results.value!;
  const res = r.result;
  const w = r.rewards;
  const root = useRef<HTMLElement>(null);
  const hold = story.value !== null;
  const armed = useArmed();
  // 함께하기의 판인가 (결과가 뜬 순간의 것: 방이 닫혀도 단추는 그대로)
  const coop = useMemo(() => inCoop(), [r]);

  // 이야기꾼의 한 줄 (docs/plan/story.md 5.1 · 5.2): 판의 씨앗에서 고른다
  const line = useMemo(() => {
    lastLine = lineFor({ won: r.won, result: res, depth: r.depth, byBoss: !!res.killedBy && Bosses.find(res.killedBy) !== undefined, seed: r.seed }, lastLine);
    return t(`night.results.${r.won ? 'win' : 'dawn'}.${lastLine.key}` as UiKey);
  }, [r]);

  const legs = useMemo(() => accountLegs(r.accountXpBefore, r.accountXpBefore + w.accountXp), [r]);
  // 굴은 판 결과를 이미 받았다: 풍선은 판 뒤의 밤눈(다음 단계까지 남은 것, 지금까지 는 것)을 적는다
  const eyeTip = useMemo(() => accountTip(), [r]);
  const stamps = useMemo(() => stampsOf(r), [r]);
  const leveled = w.levelAfter > w.levelBefore;
  const time = useMemo(() => resultsTimeline(w.feathers, legs.length, stamps.length + (leveled ? 1 : 0)), [w.feathers, legs.length, stamps.length, leveled]);
  const [e, finish] = useClock(hold, time.end);
  const finished = e >= time.end;

  // 도장이 찍힐 때마다 한 번씩 소리
  const shownStamps = Math.max(0, Math.min(stamps.length + (leveled ? 1 : 0), Math.floor((e - time.stampAt) / time.stampMs) + 1));
  const heard = useRef(0);
  const stampList = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (e === Infinity) {
      heard.current = shownStamps;
      return;
    }
    if (shownStamps > heard.current) {
      heard.current = shownStamps;
      uiSound('stamp');
      follow(stampList.current?.children[shownStamps - 1]);
    }
  }, [shownStamps, e]);

  const skip = (): void => {
    if (!armed.current || hold) return;
    if (!finished) finish();
  };
  /** 단추: 세는 중이면 먼저 끝까지 보이고, 다 보인 뒤에야 한다 */
  const act = (fn: () => void) => (): void => {
    if (!armed.current || hold) return;
    if (!finished) {
      finish();
      return;
    }
    fn();
  };

  useFirstFocus(root, 'open', !hold);
  useEffect(
    () =>
      pushBack(() => {
        // 이야기 토막이 위에 떠 있으면 그것을 덮는다
        if (story.peek()) session.ackStory();
        else skip();
      }),
    [],
  );
  useEffect(() => {
    const onKey = (ev: KeyboardEvent): void => {
      if (hold || dialogOpen() || finished) return;
      if (!advanceKey(ev)) return;
      ev.preventDefault();
      skip();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // 밤눈 막대
  const eye = legAt(legs, e - time.eyeAt, time.legMs);
  const eyeLevel = legs[eye.index]?.level ?? w.levelAfter;
  const eyeUp = leveled && e >= time.eyeAt + time.legMs;

  const feathers = countAt(w.feathers, e - time.featherAt, time.featherMs);
  const eggs = countAt(w.eggs, e - time.featherAt, Math.min(time.featherMs, 480));
  const bosses = res.bossKills.map((id) => Bosses.find(id)).filter((b) => b !== undefined);
  // 진 판: 마지막에 친 닭 (판이 기록한 killedBy 가 닭이나 우두머리일 때만)
  const downBy = !r.won && res.killedBy ? (Bosses.find(res.killedBy) ?? Enemies.find(res.killedBy)) : undefined;
  const titleText = r.won ? t('night.results.won') : t('night.results.lost');
  const empty = stamps.length === 0 && !leveled && w.eggs === 0;
  const allStamps: Stamp[] = leveled
    ? [{ key: 'eye', seal: t('night.results.seal.eye'), text: t('night.results.accountUp'), tip: { name: t('night.results.account', { n: w.levelAfter }), desc: t('res.accountTip') } }, ...stamps]
    : stamps;

  return (
    <section
      class={`rres rres--${r.won ? 'won' : 'lost'} ${calm() ? 'is-calm' : ''} ${hold ? 'is-held' : ''}`}
      data-surface={r.won ? 'night' : 'paper'}
      data-nav-scope="modal"
      ref={root}
      aria-label={titleText}
      onClick={(ev) => {
        if (!(ev.target as Element).closest('button, [tabindex]')) skip();
      }}
    >
      <div class="rres__page">
        <header class="rres__title">
          <VTitle text={titleText.replace(/\.$/, '')} sub={line} size="lg" />
        </header>

        <Paper class="rres__sheet" tone={r.won ? 'paper' : 'lit'} seed={r.won ? 61 : 59} lift={3} rough={1.7} step={40}>
          <div class="rres__frame">
            <section class="rres__night" aria-label={t('night.results.night')}>
              <h2 class="rres__head">
                {t('night.results.night')}
                {(r.mode === 'endless' || r.mode === 'daily' || r.depth > 0) && (
                  <span class="rres__terms">
                    {r.mode === 'endless' && <span>{t('night.results.mode.endless')}</span>}
                    {r.mode === 'daily' && <span>{t('night.results.mode.daily')}</span>}
                    {r.depth > 0 && <span>{t('night.map.depth', { n: r.depth })}</span>}
                  </span>
                )}
              </h2>
              <dl class="rres__ledger">
                <div>
                  <dt>{t('night.results.reached')}</dt>
                  <dd>{actName(res.act)}</dd>
                </div>
                <div>
                  <dt>{t('night.results.time')}</dt>
                  <dd class="num">{clock(res.time)}</dd>
                </div>
                <div>
                  <dt>{t('night.results.kills')}</dt>
                  <dd class="num">{comma(res.kills)}</dd>
                </div>
                <div>
                  <dt>{t('night.results.level')}</dt>
                  <dd>{t('night.build.level', { n: res.level })}</dd>
                </div>
                <div class="rres__bosses">
                  <dt>{t('night.results.bosses')}</dt>
                  <dd>{bosses.length > 0 ? bosses.map((b) => tx(b.name)).join(' · ') : <span class="rres__none">{t('night.results.none')}</span>}</dd>
                </div>
                {downBy && (
                  <div class="rres__down">
                    <dt>{t('night.results.downBy')}</dt>
                    <dd>{tx(downBy.name)}</dd>
                  </div>
                )}
              </dl>
              <h3 class="rres__sub">{t('night.results.build')}</h3>
              <BuildStrip build={buildOfResult(res.build)} />
              <TeamTally />
            </section>

            <section class="rres__den" aria-label={t('night.results.den')}>
              <h2 class="rres__head">{t('night.results.den')}</h2>
              <div class="rres__purse">
                <div class="rres__coin" tabIndex={0} {...tipProps({ name: t('res.feathers'), desc: t('res.feathersTip') })}>
                  <span class="rres__icon">
                    <IconCanvas icon={{ motif: 'feather' }} />
                  </span>
                  <b class="rres__big num">{comma(feathers)}</b>
                  <span class="rres__k">{t('night.results.feathers')}</span>
                </div>
                {w.eggs > 0 && (
                  <div class="rres__coin" tabIndex={0} {...tipProps({ name: t('res.eggs'), desc: t('res.eggsTip') })}>
                    <span class="rres__icon">
                      <IconCanvas icon={{ motif: 'goldegg' }} />
                    </span>
                    <b class="rres__big num">{comma(eggs)}</b>
                    <span class="rres__k">{t('night.results.eggs')}</span>
                  </div>
                )}
              </div>

              <div class="rres__eye" tabIndex={0} {...tipProps(eyeTip)}>
                <span class="rres__eyename">{t('night.results.account', { n: eyeUp ? w.levelAfter : eyeLevel })}</span>
                <Meter value={eye.fill} max={1} label={t('res.account')} class="rres__bar" />
                <span class="rres__xp num">+{comma(w.accountXp)}</span>
              </div>
              {leveled && r.gains.length > 0 && (
                <ul class={`rres__gains ${eyeUp ? 'is-in' : ''}`}>
                  {r.gains.map((g, i) => (
                    <li key={i}>{g}</li>
                  ))}
                </ul>
              )}

              {empty ? (
                finished && <p class="rres__nothing">{t('night.results.nothing')}</p>
              ) : (
                <ul class="rres__stamps" ref={stampList}>
                  {allStamps.map((s, i) => (
                    <li key={s.key} class={i < shownStamps ? 'is-in' : ''} tabIndex={i < shownStamps ? 0 : -1} {...tipProps(s.tip)}>
                      <Seal label={s.seal} size="xs" cut="line" />
                      <span>{s.text}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <footer class="rres__acts">
              {coop ? (
                // 함께하기의 판은 같은 판을 혼자 다시 열 수 없다: 함께하기 장으로 돌아가 방을 새로 연다
                <Button variant="primary" onPress={act(() => toLobby())} autoFocus sealSize="md">
                  {t('coop.run.toLobby')}
                </Button>
              ) : (
                <Button variant="primary" onPress={act(() => session.again())} autoFocus sealSize="md">
                  {t('night.results.again')}
                </Button>
              )}
              <Button onPress={act(() => session.toHub())}>{t('night.results.home')}</Button>
            </footer>
          </div>
        </Paper>
      </div>
    </section>
  );
}

defineOverlay({
  id: 'results',
  order: ORDER.results,
  when: () => results.value !== null,
  Component: ResultsOverlay,
});
