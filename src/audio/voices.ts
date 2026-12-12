/**
 * 목소리 장부. 같은 소리가 몰릴 때 줄이고, 자리가 모자랄 때 누구를 내보낼지 정한다.
 * 셈만 한다(소리를 내지 않는다) — 그래서 Node 에서 시험할 수 있다.
 */

/** 한꺼번에 울릴 수 있는 효과음의 수 */
export const MAX_VOICES = 40;
/** 연달아 부를 때 귀가 지치지 않게 줄이는 정도 */
const FATIGUE = 0.2;
/** 지침이 풀리는 시간(초) */
const FATIGUE_TIME = 0.5;

export interface VoiceRule {
  /** 이 소리가 동시에 울릴 수 있는 수 */
  voices: number;
  /** 같은 소리 사이 최소 간격(초) */
  gap: number;
  /** 0..3. 높을수록 끝까지 남는다 */
  prio: number;
}

export interface Admit {
  /** 새 목소리를 낸다 */
  ok: boolean;
  /** ok: 새 목소리의 번호. !ok: 대신 조금 키울 목소리의 번호(-1 이면 없음) */
  id: number;
  /** ok: 세기 배수. !ok: 키울 목소리의 새 세기 배수 */
  gain: number;
  /** 내보낼 목소리들 */
  steal: number[];
}

interface Slot {
  id: number;
  name: string;
  start: number;
  end: number;
  prio: number;
}

interface NameState {
  last: number;
  heat: number;
  lastId: number;
  lastGain: number;
  bumps: number;
}

export class VoiceBook {
  private readonly max: number;
  private slots: Slot[] = [];
  private readonly names = new Map<string, NameState>();
  private nextId = 1;

  constructor(max: number = MAX_VOICES) {
    this.max = max;
  }

  /** 지금 울리고 있는 수 */
  active(t: number): number {
    this.prune(t);
    return this.slots.length;
  }

  private prune(t: number): void {
    if (this.slots.length === 0) return;
    this.slots = this.slots.filter((s) => s.end > t);
  }

  /**
   * name 을 t 에 dur 초 동안 울려도 되는가.
   * 간격 안에 또 불렸으면 새로 내지 않고, 방금 낸 목소리를 조금 키운다(여럿이 한꺼번에 맞은 느낌).
   */
  admit(name: string, rule: VoiceRule, t: number, dur: number): Admit {
    this.prune(t);
    let st = this.names.get(name);
    if (!st) {
      st = { last: -1e9, heat: 0, lastId: -1, lastGain: 1, bumps: 0 };
      this.names.set(name, st);
    }
    const since = t - st.last;
    if (since < rule.gap && since >= 0) {
      st.bumps++;
      const alive = this.slots.some((s) => s.id === st.lastId);
      return { ok: false, id: alive ? st.lastId : -1, gain: st.lastGain * Math.min(1.5, 1 + 0.12 * st.bumps), steal: [] };
    }
    const steal: number[] = [];
    // 이 소리의 몫이 찼으면 가장 오래된 제 목소리를 내보낸다
    const mine = this.slots.filter((s) => s.name === name);
    if (mine.length >= rule.voices) {
      mine.sort((a, b) => a.start - b.start);
      for (let i = 0; i <= mine.length - rule.voices; i++) steal.push(mine[i]!.id);
    }
    // 방 전체가 찼으면 가장 덜 중요한, 가장 오래된 목소리를 내보낸다. 나보다 중요한 것뿐이면 내가 빠진다
    if (this.slots.length - steal.length >= this.max) {
      let victim: Slot | null = null;
      for (const s of this.slots) {
        if (steal.includes(s.id)) continue;
        if (!victim || s.prio < victim.prio || (s.prio === victim.prio && s.start < victim.start)) victim = s;
      }
      if (!victim || victim.prio > rule.prio) return { ok: false, id: -1, gain: 0, steal: [] };
      steal.push(victim.id);
    }
    if (steal.length > 0) this.slots = this.slots.filter((s) => !steal.includes(s.id));
    st.heat = st.heat * Math.exp(-Math.max(0, since) / FATIGUE_TIME) + 1;
    const gain = 1 / Math.sqrt(1 + FATIGUE * (st.heat - 1));
    const id = this.nextId++;
    st.last = t;
    st.lastId = id;
    st.lastGain = gain;
    st.bumps = 0;
    this.slots.push({ id, name, start: t, end: t + dur, prio: rule.prio });
    return { ok: true, id, gain, steal };
  }

  clear(): void {
    this.slots = [];
    this.names.clear();
  }
}

/** 이 거리까지는 줄지 않는다(월드 단위) */
const NEAR = 220;
/** 여기서 반으로 준다 */
const HALF = 520;
/** 화면 가장자리쯤에서 좌우가 다 벌어진다 */
const PAN_RANGE = 700;
const PAN_MAX = 0.8;

export interface Placed {
  gain: number;
  pan: number;
}

/**
 * 듣는 이(화면 가운데) 기준으로 소리의 크기와 좌우를 정한다.
 * carry 가 클수록 멀리 간다. 들리지 않을 만큼 멀면 null.
 */
export function place(lx: number, ly: number, x: number, y: number, carry: number): Placed | null {
  const dx = x - lx;
  const dy = y - ly;
  const d = Math.hypot(dx, dy) / Math.max(0.25, carry);
  let gain = 1;
  if (d > NEAR) {
    const k = (d - NEAR) / HALF;
    gain = 1 / (1 + k * k);
  }
  if (gain < 0.03) return null;
  const pan = Math.max(-PAN_MAX, Math.min(PAN_MAX, (dx / PAN_RANGE) * PAN_MAX));
  return { gain, pan };
}

/** 0..1 의 음량 손잡이를 실제 배수로. 귀는 제곱에 가깝게 듣는다 */
export const volumeToGain = (v: number): number => {
  const c = v < 0 ? 0 : v > 1 ? 1 : v;
  return c * c;
};
