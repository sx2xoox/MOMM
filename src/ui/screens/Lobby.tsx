/**
 * 굴의 함께하기 장. 세 갈래다.
 *  - 고르기: 방 만들기(인장 하나) · 방 들어가기(번호 다섯 칸) · 중계 주소(설정에 남는다)
 *  - 방 안: 큰 방 번호와 베끼기 · 자리 넷(이름 · 밤손님 · 채비) · 나의 밤손님 고르기 · 판의 규칙(방장만 고친다) · 출발/채비 인장
 *  - 문제: 무엇이 안 됐는지 한 줄, 무엇을 할지 한 줄. 붙는 중은 5초를 넘기지 않는다.
 * 방의 상태는 lobby/store.ts 에 산다: 다른 장을 펴도 방은 남는다.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { tx } from '@/i18n';
import { t } from '@/i18n/ko';
import type { UiKey } from '@/i18n/ko';
import { DEPTH_MAX } from '@/meta';
import type { Lobby as NetLobby, LobbyPlayer, LobbyState } from '@/net';
import { ELEMENT_COLOR } from '@/render/palette';
import { Characters, Mutators, Weapons } from '@/sim/registry';
import type { CharacterDef } from '@/sim/types';
import { Button, Glyph, IconTile, Seal, markOf, Toggle, toast, tipProps } from '../components';
import type { TipContent } from '../components';
import { extrasOpen, signedPercent, whimGroups } from '../logic/depart';
import { meta } from '../meta';
import {
  ROOM_CODE_LENGTH,
  backToChoose,
  cleanCode,
  codeDraft,
  conn,
  createRoom,
  joinRoom,
  leaveRoom,
  myPick,
  pageRelay,
  queryRelay,
  retry,
  toolsOf,
  type Problem,
} from './lobby/store';
import './lobby/lobby.css';

const lines = (d?: ReadonlyArray<{ ko: string; en?: string }>): string[] => (d ?? []).map((l) => tx(l));

/** 깊이 숫자와 그 줄의 풍선: 출발 장과 같은 꼴(이름 · 한 줄 · 더 보기) */
function depthTipOf(depth: number): TipContent {
  const def = Mutators.all().find((m) => m.kind === 'depth' && m.depth === depth);
  return depth > 0 && def
    ? { name: t('depart.depthName', { n: depth, name: tx(def.name) }), desc: tx(def.desc), detail: lines(def.detail) }
    : { name: `${t('depart.depthLabel')} ${depth}`, desc: t('depart.depthBase') };
}

export function Lobby() {
  const c = conn.value;
  switch (c.kind) {
    case 'choose':
      return <Choose />;
    case 'connecting':
      return <Connecting how={c.how} />;
    case 'room':
      return <Room lobby={c.lobby} />;
    case 'problem':
      return <ProblemView why={c.why} />;
  }
}

// ── 고르기 ───────────────────────────────────────────────────────────────────

function Choose() {
  const code = codeDraft.value;
  const full = code.length === ROOM_CODE_LENGTH;
  const join = (): void => {
    if (full) joinRoom(code);
  };
  return (
    <div class="lobby-page lobby-page--choose">
      <div class="lobby__ways">
        <section class="lobby__way lobby__way--create" aria-labelledby="lobby-create">
          <h3 id="lobby-create">{t('coop.choose.createHead')}</h3>
          <p class="lobby__line">{t('coop.choose.createLine')}</p>
          <p class="lobby__line lobby__line--soft">{t('coop.choose.createLine2')}</p>
          <div class="lobby__act">
            <Seal label={t('coop.choose.createSeal')} size="lg" onPress={createRoom} autoFocus />
          </div>
        </section>
        <section class="lobby__way lobby__way--join" aria-labelledby="lobby-join">
          <h3 id="lobby-join">{t('coop.choose.joinHead')}</h3>
          <p class="lobby__line">{t('coop.choose.joinLine')}</p>
          <CodeField value={code} onChange={(v) => (codeDraft.value = v)} onEnter={join} />
          <div class="lobby__act lobby__act--text">
            <Button onPress={join} disabled={!full}>
              {t('coop.choose.join')}
            </Button>
          </div>
        </section>
      </div>
      <RelayField folded />
    </div>
  );
}

/** 방 번호 다섯 칸. 칸은 그림이고, 글은 그 위에 겹친 투명한 칸 하나가 받는다(붙여 넣기 · 지우기가 그대로 된다) */
function CodeField({ value, onChange, onEnter }: { value: string; onChange: (v: string) => void; onEnter: () => void }) {
  const [focus, setFocus] = useState(false);
  const at = Math.min(value.length, ROOM_CODE_LENGTH - 1);
  return (
    <label class={`codefield ${focus ? 'is-focus' : ''}`}>
      <span class="codefield__cells" aria-hidden="true">
        {Array.from({ length: ROOM_CODE_LENGTH }, (_, i) => (
          <span key={i} class={`codefield__cell ${focus && i === at ? 'is-at' : ''} ${value[i] ? 'is-filled' : ''}`}>
            {value[i] ?? ''}
          </span>
        ))}
      </span>
      <input
        class="codefield__input"
        type="text"
        value={value}
        maxLength={12}
        spellcheck={false}
        autocomplete="off"
        autocapitalize="characters"
        aria-label={t('coop.choose.code')}
        data-lobby-code=""
        onInput={(ev) => {
          const el = ev.currentTarget as HTMLInputElement;
          const v = cleanCode(el.value);
          if (el.value !== v) el.value = v;
          onChange(v);
        }}
        onKeyDown={(ev) => {
          if (ev.key === 'Enter') onEnter();
        }}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
      />
    </label>
  );
}

/**
 * 중계 주소: 비워 두면 이 페이지의 /relay. 적은 것은 설정에 남는다.
 * 고르기 장(folded)에서는 기본 주소로 될 때 칸을 접어 두고 단추 하나만 둔다: 처음 온 사람에게 ws:// 주소를 내밀지 않는다.
 */
function RelayField({ folded = false }: { folded?: boolean }) {
  const saved = meta.save.value.settings.relay ?? '';
  const [draft, setDraft] = useState(saved);
  useEffect(() => setDraft(saved), [saved]);
  // 비워 두면 쓰는 주소: 페이지 주소의 ?relay= → 이 페이지의 /relay
  const fallback = queryRelay() || pageRelay();
  const [open, setOpen] = useState(!folded || saved !== '' || !fallback);
  const input = useRef<HTMLInputElement>(null);
  const opened = useRef(false);
  useEffect(() => {
    if (open && opened.current) input.current?.focus();
  }, [open]);
  const commit = (): void => {
    const v = draft.trim();
    if (v !== saved) meta.setSettings({ relay: v });
  };
  if (!open) {
    return (
      <div class="lobby__relay lobby__relay--folded">
        <Button
          variant="quiet"
          onPress={() => {
            opened.current = true;
            setOpen(true);
          }}
          tip={{ name: t('coop.choose.relay'), desc: t('coop.choose.relayTip'), detail: [t('coop.choose.relayDetail')] }}
        >
          {t('coop.choose.relayOpen')}
        </Button>
      </div>
    );
  }
  return (
    <div class="lobby__relay">
      <label class="field">
        <span class="field__label" {...tipProps({ name: t('coop.choose.relay'), desc: t('coop.choose.relayTip'), detail: [t('coop.choose.relayDetail')] })}>
          {t('coop.choose.relay')}
        </span>
        <input
          ref={input}
          class="field__input lobby__relayin"
          type="text"
          value={draft}
          placeholder={fallback}
          spellcheck={false}
          autocomplete="off"
          data-lobby-relay=""
          onInput={(ev) => setDraft((ev.currentTarget as HTMLInputElement).value)}
          onBlur={commit}
          onKeyDown={(ev) => {
            if (ev.key === 'Enter') (ev.currentTarget as HTMLInputElement).blur();
          }}
        />
        <span class="field__hint">
          {fallback ? t('coop.choose.relayHint') : t('coop.choose.relayNone')}
          {saved !== '' && (
            <Button
              variant="quiet"
              class="lobby__reset"
              onPress={() => {
                setDraft('');
                meta.setSettings({ relay: '' });
              }}
            >
              {t('coop.choose.relayReset')}
            </Button>
          )}
        </span>
      </label>
    </div>
  );
}

// ── 붙는 중 · 문제 ───────────────────────────────────────────────────────────

function Connecting({ how }: { how: 'create' | 'join' }) {
  return (
    <div class="lobby-page lobby-page--note" aria-busy="true">
      <p class="lobby__big">{t(how === 'create' ? 'coop.wait.create' : 'coop.wait.join')}</p>
      {/* 붓 한 획이 5초에 걸쳐 그어진다: 다 그어지기 전에 답이 오거나, 문제로 넘어간다 */}
      <span class="lobby__stroke" aria-hidden="true" />
      <div class="lobby__notebtns">
        <Button onPress={leaveRoom} autoFocus>
          {t('coop.wait.cancel')}
        </Button>
      </div>
    </div>
  );
}

const PROBLEM_LINES: Record<Problem, [UiKey, UiKey]> = {
  unreachable: ['coop.problem.unreachable', 'coop.problem.unreachableDo'],
  noRoom: ['coop.problem.noRoom', 'coop.problem.noRoomDo'],
  full: ['coop.problem.full', 'coop.problem.fullDo'],
  rate: ['coop.problem.rate', 'coop.problem.rateDo'],
  bad: ['coop.problem.bad', 'coop.problem.badDo'],
  hostLeft: ['coop.problem.hostLeft', 'coop.problem.hostLeftDo'],
  lost: ['coop.problem.lost', 'coop.problem.lostDo'],
  startFailed: ['coop.problem.startFailed', 'coop.problem.startFailedDo'],
};
/** 더 보기(Tab) 뒤에만 두는 줄: 중계를 띄우는 법 같은 손볼 이의 말 */
const PROBLEM_DETAIL: Partial<Record<Problem, UiKey>> = {
  unreachable: 'coop.problem.unreachableDetail',
};

function ProblemView({ why }: { why: Problem }) {
  const [what, todo] = PROBLEM_LINES[why];
  const detail = PROBLEM_DETAIL[why];
  // 중계 주소가 틀렸을 수 있는 문제에는 주소 칸을 함께 둔다
  const relay = why === 'unreachable' || why === 'bad';
  const again = why !== 'hostLeft' && why !== 'full' && why !== 'startFailed';
  return (
    <div class="lobby-page lobby-page--note" role="alert" data-lobby-problem={why}>
      <p class="lobby__big">{t(what)}</p>
      <p class="lobby__line" tabIndex={detail ? 0 : undefined} {...tipProps(detail ? { name: t(what), desc: t(todo), detail: [t(detail)] } : null)}>
        {t(todo)}
      </p>
      <div class="lobby__notebtns">
        {again && (
          <Button onPress={retry} autoFocus>
            {t('coop.problem.retry')}
          </Button>
        )}
        <Button onPress={backToChoose} autoFocus={!again}>
          {t('coop.problem.back')}
        </Button>
      </div>
      {relay && <RelayField />}
    </div>
  );
}

// ── 방 안 ────────────────────────────────────────────────────────────────────

function Room({ lobby }: { lobby: NetLobby }) {
  const s = lobby.state.value;
  if (s.phase === 'starting' || s.phase === 'run') {
    return (
      <div class="lobby-page lobby-page--note" aria-busy="true">
        <p class="lobby__big">{t('coop.wait.starting')}</p>
        <span class="lobby__stroke" aria-hidden="true" />
      </div>
    );
  }
  const me = s.players.find((p) => p.self) ?? null;
  return (
    <div class="lobby-page lobby-page--room" data-lobby-room={s.room}>
      <section class="lobby__codebox" aria-label={t('coop.room.code')}>
        <h3>{t('coop.room.code')}</h3>
        <RoomCode code={s.room} />
        <p class="lobby__line lobby__line--soft">{t('coop.room.share')}</p>
        <div class="lobby__leave">
          <Button variant="quiet" onPress={leaveRoom} tip={s.isHost ? { name: t('coop.room.leave'), desc: t('coop.room.leaveTip') } : null}>
            {t('coop.room.leave')}
          </Button>
        </div>
      </section>

      <section class="lobby__middle">
        <h3>{t('coop.room.seats')}</h3>
        <Seats players={s.players} />
        {me && <Picker lobby={lobby} me={me} />}
      </section>

      <section class="lobby__terms">
        <h3>
          {t('coop.room.rules')}
          {!s.isHost && <span class="lobby__who">{t('coop.room.rulesGuest')}</span>}
        </h3>
        {s.isHost ? <HostRules lobby={lobby} s={s} /> : <GuestRules s={s} />}
        <Action lobby={lobby} s={s} me={me} />
      </section>
    </div>
  );
}

function RoomCode({ code }: { code: string }) {
  const copy = (): void => {
    const done = (): void => toast(t('coop.room.copied'));
    const fail = (): void => toast(t('coop.room.copyFail'));
    try {
      const clip = navigator.clipboard;
      if (!clip) {
        fail();
        return;
      }
      clip.writeText(code).then(done, fail);
    } catch {
      fail();
    }
  };
  return (
    <div class="roomcode">
      <output class="roomcode__text ink-rough" aria-label={`${t('coop.room.code')} ${code.split('').join(' ')}`} data-room-code={code}>
        {code}
      </output>
      <Button onPress={copy}>{t('coop.room.copy')}</Button>
    </div>
  );
}

function charName(id: string): string {
  return tx(Characters.find(id)?.name) || id;
}

function Seats({ players }: { players: readonly LobbyPlayer[] }) {
  const rows: Array<LobbyPlayer | null> = [...players];
  while (rows.length < 4) rows.push(null);
  return (
    <ol class="seats">
      {rows.map((p, i) => {
        if (p === null) {
          return (
            <li key={`e${i}`} class="seat seat--empty">
              <span class="seat__num num">{i + 1}</span>
              <span class="seat__blank" aria-hidden="true" />
              <span class="seat__who">
                <span class="seat__name seat__name--empty">{t('coop.room.empty')}</span>
              </span>
            </li>
          );
        }
        const def = Characters.find(p.charId);
        const weapon = p.weaponId ? Weapons.find(p.weaponId) : def ? Weapons.find(def.weapon) : undefined;
        const name = charName(p.charId);
        return (
          <li key={p.peer} class={`seat ${p.self ? 'is-self' : ''}`} data-seat={i} data-ready={p.ready || p.host ? '1' : '0'}>
            <span class="seat__num num">{i + 1}</span>
            <IconTile icon={{ motif: p.charId }} size="sm" label={name} tip={def ? { name, desc: tx(def.epithet) } : null} />
            <span class="seat__who">
              <span class="seat__name">
                {p.name}
                {p.self && <i class="seat__me">{t('coop.room.me')}</i>}
              </span>
              <span class="seat__kit">
                {name}
                {weapon ? ` · ${tx(weapon.name)}` : ''}
              </span>
            </span>
            <span class="seat__mark">
              {p.host ? (
                <span class="seat__host">{t('coop.room.host')}</span>
              ) : p.ready ? (
                <Seal label={t('coop.room.ready')} size="xs" cut="line" stampIn tip={{ name: t('coop.room.ready'), desc: t('coop.room.readyDone') }} />
              ) : (
                <span class="seat__wait">{t('coop.room.choosing')}</span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function lockedTip(): TipContent {
  return { name: t('depart.lockedName'), desc: t('depart.unlockUnknown') };
}

/** 나의 밤손님: 굴의 명단을 작게. 채비를 마친 손님은 풀어야 바꿀 수 있다 */
function Picker({ lobby, me }: { lobby: NetLobby; me: LobbyPlayer }) {
  const chars = Characters.all();
  const locked = !me.host && me.ready;
  const current = Characters.find(me.charId);
  const tools = current ? toolsOf(current) : [];
  const weaponId = me.weaponId ?? current?.weapon ?? '';
  const pick = (c: CharacterDef, weapon?: string): void => {
    if (locked || !meta.isUnlocked(c)) return;
    const tool = weapon ?? (c.id === me.charId ? weaponId : (myPickFor(c) ?? c.weapon));
    meta.setLast({ charId: c.id, weaponId: tool });
    lobby.pick(c.id, tool);
  };
  return (
    <div class={`lobby__pick ${locked ? 'is-locked' : ''}`}>
      <h3>{t('coop.room.pick')}</h3>
      <ul class="lobby__roster">
        {chars.map((c) => {
          const open = meta.isUnlocked(c);
          const name = tx(c.name);
          return (
            <li key={c.id}>
              <IconTile
                icon={{ motif: c.id }}
                size="sm"
                label={open ? name : t('depart.lockedName')}
                locked={!open}
                selected={c.id === me.charId}
                dim={locked && c.id !== me.charId}
                onPress={() => pick(c)}
                tip={open ? { name, desc: tx(c.epithet) } : lockedTip()}
              />
            </li>
          );
        })}
      </ul>
      {tools.length > 1 && current && (
        <ul class="lobby__tools">
          {tools.map((tool) => {
            const def = Weapons.find(tool.id);
            if (!def) return null;
            return (
              <li key={tool.id}>
                <IconTile
                  icon={def.icon}
                  size="xs"
                  label={tool.open ? tx(def.name) : t('depart.toolLockedName')}
                  band={ELEMENT_COLOR[def.element]}
                  mark={markOf(def.element)}
                  locked={!tool.open}
                  selected={tool.id === weaponId}
                  dim={locked && tool.id !== weaponId}
                  onPress={() => tool.open && pick(current, tool.id)}
                  tip={tool.open ? { name: tx(def.name), desc: tx(def.desc) } : { name: t('depart.toolLockedName'), desc: t('depart.toolLocked', { n: tool.need }) }}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** 다른 밤손님으로 바꿀 때 들 연장: 굴에 남은 고른 연장이 그 밤손님의 것이면 그것 */
function myPickFor(c: CharacterDef): string | null {
  const last = myPick();
  if (last && last.char.id === c.id) return last.weaponId;
  return null;
}

function HostRules({ lobby, s }: { lobby: NetLobby; s: LobbyState }) {
  const extras = extrasOpen(meta.save.value.counters);
  const deepest = meta.maxDepth();
  const whimDefs = Mutators.all().filter((m) => m.kind === 'whim');
  const st = s.settings;
  const setDepth = (d: number): void => {
    const depth = Math.min(deepest, Math.max(0, d));
    if (depth !== st.depth) {
      lobby.setSettings({ depth });
      meta.setLast({ depth });
    }
  };
  const toggleWhim = (id: string, on: boolean): void => {
    const whims = on ? [...st.whims, id] : st.whims.filter((w) => w !== id);
    lobby.setSettings({ whims });
    meta.setLast({ whims });
  };
  const depthDef = Mutators.all().find((m) => m.kind === 'depth' && m.depth === st.depth);
  return (
    <div class="lobby__rules">
      <div class="lobby__block">
        <h4>{t('depart.modeLabel')}</h4>
        <div class="lobby__modes">
          {(['story', 'endless'] as const).map((m) => (
            <Button
              key={m}
              active={st.mode === m}
              disabled={!extras && m !== 'story'}
              onPress={() => st.mode !== m && lobby.setSettings({ mode: m })}
              tip={!extras && m !== 'story' ? { name: t(`mode.${m}` as UiKey), desc: t('depart.modeGate') } : null}
            >
              {t(`mode.${m}` as UiKey)}
            </Button>
          ))}
        </div>
        <p class="lobby__line lobby__line--soft">{t(`mode.${st.mode}Line` as UiKey)}</p>
      </div>
      {extras ? (
        <div class="lobby__block">
          <h4>{t('depart.depthLabel')}</h4>
          <div class="lobby__depth">
            <button type="button" class="stepbtn" aria-label={t('depart.depthLess')} aria-disabled={st.depth <= 0 ? 'true' : undefined} onClick={() => setDepth(st.depth - 1)}>
              <Glyph name="minus" />
            </button>
            <output class="lobby__depthnum num ink-rough" aria-label={`${t('depart.depthLabel')} ${st.depth}`} tabIndex={0} {...tipProps(depthTipOf(st.depth))}>
              {st.depth}
            </output>
            <button
              type="button"
              class="stepbtn"
              aria-label={t('depart.depthMore')}
              aria-disabled={st.depth >= deepest ? 'true' : undefined}
              onClick={() => setDepth(st.depth + 1)}
              {...tipProps(st.depth >= deepest && st.depth < DEPTH_MAX ? { name: `${t('depart.depthLabel')} ${st.depth + 1}`, desc: t('depart.depthNeed', { n: st.depth }) } : null)}
            >
              <Glyph name="plus" />
            </button>
          </div>
          <p class="lobby__line lobby__line--soft" {...tipProps(depthTipOf(st.depth))}>
          {st.depth === 0 || !depthDef ? t('depart.depthBase') : tx(depthDef.desc)}
        </p>
        </div>
      ) : (
        <p class="lobby__line lobby__line--soft">{t('depart.gate')}</p>
      )}
      {extras && whimDefs.length > 0 && (
        <div class="lobby__block lobby__block--whims">
          <h4>{t('depart.whimsLabel')}</h4>
          <ul class="lobby__whims scroll">
            {whimGroups(whimDefs).flatMap((g) => g.whims).map((w) => {
              const open = meta.isUnlocked(w);
              return (
                <li key={w.id}>
                  <Toggle
                    checked={st.whims.includes(w.id)}
                    onChange={(on) => toggleWhim(w.id, on)}
                    disabled={!open}
                    label={tx(w.name)}
                    note={w.bounty ? signedPercent(w.bounty) : undefined}
                    tip={open ? { name: tx(w.name), desc: tx(w.desc), detail: lines(w.detail) } : { name: tx(w.name), desc: t('depart.whimLockedUnknown') }}
                  />
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function GuestRules({ s }: { s: LobbyState }) {
  const st = s.settings;
  const depthDef = Mutators.all().find((m) => m.kind === 'depth' && m.depth === st.depth);
  return (
    <div class="lobby__rules lobby__rules--read">
      <div class="lobby__block">
        <h4>{t('depart.modeLabel')}</h4>
        <p class="lobby__value">{t(`mode.${st.mode}` as UiKey)}</p>
        <p class="lobby__line lobby__line--soft">{t(`mode.${st.mode}Line` as UiKey)}</p>
      </div>
      <div class="lobby__block">
        <h4>{t('depart.depthLabel')}</h4>
        <p class="lobby__value lobby__depthnum num" tabIndex={0} {...tipProps(depthTipOf(st.depth))}>
          {st.depth}
        </p>
        <p class="lobby__line lobby__line--soft" {...tipProps(depthTipOf(st.depth))}>
          {st.depth === 0 || !depthDef ? t('depart.depthBase') : tx(depthDef.desc)}
        </p>
      </div>
      <div class="lobby__block lobby__block--whims">
        <h4>{t('depart.whimsLabel')}</h4>
        {st.whims.length === 0 ? (
          <p class="lobby__line lobby__line--soft">{t('coop.room.noWhims')}</p>
        ) : (
          <ul class="lobby__whimlist scroll">
            {st.whims.map((id) => {
              const def = Mutators.find(id);
              if (!def) return null;
              return (
                <li key={id} tabIndex={0} {...tipProps({ name: tx(def.name), desc: tx(def.desc), detail: lines(def.detail) })}>
                  {tx(def.name)}
                  {def.bounty ? <span class="num">{signedPercent(def.bounty)}</span> : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

/** 방장은 출발 인장, 손님은 채비 인장. 인장 하나뿐이다 */
function Action({ lobby, s, me }: { lobby: NetLobby; s: LobbyState; me: LobbyPlayer | null }) {
  // 규칙이 바뀌어 채비가 풀렸으면 한 번 알린다
  const wasReady = useRef(false);
  const ready = me?.ready === true && !s.isHost;
  useEffect(() => {
    if (!s.isHost && wasReady.current && !ready) toast(t('coop.room.readyChanged'));
    wasReady.current = ready;
  }, [ready, s.settings.depth, s.settings.mode, s.settings.whims.join(',')]);

  if (s.isHost) {
    const alone = s.players.length < 2;
    const line = alone ? t('coop.room.goAlone') : s.canStart ? t('coop.room.goReady') : t('coop.room.goWait');
    return (
      <div class="lobby__go">
        <p class="lobby__line lobby__line--soft">{line}</p>
        <Seal label={t('coop.room.go')} size="lg" onPress={() => lobby.start()} disabled={!s.canStart} tip={s.canStart ? null : { name: t('coop.room.go'), desc: line }} />
      </div>
    );
  }
  return (
    <div class="lobby__go">
      <p class="lobby__line lobby__line--soft">{ready ? t('coop.room.readyUndo') : t('coop.room.readyLine')}</p>
      <Seal
        label={t('coop.room.ready')}
        size="lg"
        cut={ready ? 'line' : 'fill'}
        stampIn={ready}
        onPress={() => lobby.setReady(!ready)}
        tip={{ name: t('coop.room.ready'), desc: ready ? t('coop.room.readyUndo') : t('coop.room.readyLine') }}
      />
    </div>
  );
}
