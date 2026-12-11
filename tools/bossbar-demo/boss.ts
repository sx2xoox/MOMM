/**
 * 시연장의 가짜 우두머리. 싸움터 없이 BossBarState 만 만든다.
 * 단추와 "바쁜 싸움" 대본이 같은 손잡이(hit · heal · phaseBreak · kill …)를 쓴다.
 * 단계 경계를 넘으면 시뮬레이션처럼: 잠깐 무적, 대사 한 줄, 조금 회복.
 */
import type { BossBarState } from '@/render/hud/bossSlot';
import { P } from '@/render/palette';
import type { BossBarSkin } from '@/sim/types';

export interface DemoSkin {
  key: BossBarSkin['edge'];
  label: string;
  id: string;
  name: string;
  title: string;
  skin: BossBarSkin;
  thresholds: number[];
  barks: string[];
}

/**
 * 재료 여섯: 우두머리 설계서(docs/plan/bosses.md)의 체력바를 따른다.
 * 인장 글자는 한글 한 음절이다 (실어 보내는 표시 글꼴에 한자가 없다. 한자를 쓰면 기기마다 다른 글꼴로 찍힌다)
 */
export const SKINS: DemoSkin[] = [
  {
    key: 'ember',
    label: '불씨',
    id: 'saebyeokjabi',
    name: '새벽잡이',
    title: '초경의 문지기',
    skin: { paper: P.paperAged, ink: P.cinnabar, seal: '새', edge: 'ember' },
    thresholds: [0.66, 0.33],
    barks: ['해는 내가 부른다.', '목이 잠겼다.', '울타리가 왜 거기 있나.', '날이 새려면 멀었다고? 두고 봐라.'],
  },
  {
    key: 'frost',
    label: '서리',
    id: 'mujeongran',
    name: '무정란',
    title: '아무도 품지 않은 알',
    skin: { paper: P.bone, ink: P.ashDark, seal: '빈', edge: 'frost' },
    thresholds: [0.66, 0.33],
    barks: ['껍질이 돈다.', '금이 간다.', '속이 울린다.', '다시 굳는다.'],
  },
  {
    key: 'ink',
    label: '먹',
    id: 'banban',
    name: '반반',
    title: '한 마리 값에 두 마리',
    skin: { paper: P.batter, ink: P.glaze, seal: '반', edge: 'ink' },
    thresholds: [0.5],
    barks: ['이번엔 네가 나가라.', '옷 좀 똑바로 입어라.', '남기지 마라.', '같이 울자.'],
  },
  {
    key: 'feather',
    label: '깃털',
    id: 'alhalmeom',
    name: '알할멈',
    title: '둥지에서 안 나오는 이',
    skin: { paper: P.henCream, ink: P.henBrown, seal: '알', edge: 'feather' },
    thresholds: [0.6, 0.3],
    barks: ['한 배 더 낳아야겠다.', '아이고 허리야.', '이건 아껴 둔 거다.', '맏이부터 깨는 놈이 어디 있나.'],
  },
  {
    key: 'gold',
    label: '금가루',
    id: 'gajjabonghwang',
    name: '가짜 봉황',
    title: '재에서 일어나는 닭',
    skin: { paper: P.paperLit, ink: P.cinnabar, seal: '척', edge: 'gold' },
    thresholds: [0.75, 0.5, 0.25],
    barks: ['날개를 보아라.', '불이 모자라다.', '봉황은 지지 않는다.', '꼬리가 탔다.'],
  },
  {
    key: 'shadow',
    label: '그림자',
    id: 'ogol',
    name: '오골',
    title: '말수가 적은 칼',
    skin: { paper: P.ink, ink: P.bone, seal: '검', edge: 'shadow' },
    thresholds: [0.5],
    barks: ['서둘렀다.', '차례를 지켜라.', '이제 보고 벤다.', '서둘렀다.'],
  },
];

export class FakeBoss {
  readonly state: BossBarState;
  hp = 1;
  dead = false;
  skin: DemoSkin;
  /** 단추로 켠 무적 (단계 전환의 무적과 따로) */
  holdInvuln = false;
  private invulnT = 0;
  private barkT = 0;
  private uidN = 100;
  /** 울음: null = 모으지 않는다 */
  crow: number | null = null;
  /** 울음이 저절로 차오르는 빠르기 (초당) */
  crowRate = 0;
  private crowFullT = 0;
  private healLater = 0;
  private healAt = 0;
  private barkIx = 0;

  constructor(skin: DemoSkin) {
    this.skin = skin;
    this.state = {
      id: skin.id,
      uid: this.uidN,
      name: skin.name,
      title: skin.title,
      skin: skin.skin,
      hpRatio: 1,
      thresholds: skin.thresholds,
      phase: 0,
      invuln: false,
      crow: null,
      bark: null,
      introT: 2.4,
      dead: false,
    };
  }

  /** 새 우두머리가 들어선다 (등장 연출을 처음부터) */
  intro(skin = this.skin): void {
    this.skin = skin;
    this.hp = 1;
    this.dead = false;
    this.invulnT = 0;
    this.barkT = 0;
    this.crow = null;
    this.crowRate = 0;
    this.healLater = 0;
    this.barkIx = 0;
    const s = this.state;
    s.uid = ++this.uidN;
    s.id = skin.id;
    s.name = skin.name;
    s.title = skin.title;
    s.skin = skin.skin;
    s.thresholds = skin.thresholds;
    s.phase = 0;
    s.introT = 2.4;
    s.dead = false;
    s.bark = null;
  }

  get invuln(): boolean {
    return this.holdInvuln || this.invulnT > 0 || this.state.introT > 0;
  }

  hit(amount: number): void {
    if (this.dead || this.invuln) return;
    this.hp = Math.max(0, this.hp - amount);
    if (this.crow !== null && this.crowFullT <= 0) this.crow = Math.max(0, this.crow - amount * 2.2);
    const s = this.state;
    while (s.phase < s.thresholds.length && this.hp < s.thresholds[s.phase]!) {
      s.phase++;
      // 단계 전환: 잠깐 무적, 한 줄, 조금 회복
      this.invulnT = 1.7;
      this.say();
      this.healLater = 0.08;
      this.healAt = 0.75;
      this.crow = null;
      this.crowRate = 0;
    }
    if (this.hp <= 0) this.kill();
  }

  heal(amount: number): void {
    if (this.dead) return;
    this.hp = Math.min(1, this.hp + amount);
  }

  /** 다음 단계 경계 바로 아래까지 깎는다 */
  phaseBreak(): void {
    const s = this.state;
    const thr = s.thresholds[s.phase];
    if (thr === undefined || this.dead) return;
    const was = this.holdInvuln;
    this.holdInvuln = false;
    this.invulnT = 0;
    this.hit(Math.max(0.005, this.hp - thr + 0.012));
    this.holdInvuln = was;
  }

  kill(): void {
    if (this.dead) return;
    this.hp = 0;
    this.dead = true;
    this.crow = null;
    this.crowRate = 0;
  }

  say(line?: string): void {
    const b = this.skin.barks;
    this.state.bark = line ?? b[this.barkIx++ % b.length]!;
    this.barkT = 2.4;
  }

  startCrow(seconds: number): void {
    this.crow = 0;
    this.crowRate = 1 / seconds;
    this.crowFullT = 0;
  }

  update(dt: number): void {
    const s = this.state;
    s.introT = Math.max(0, s.introT - dt);
    this.invulnT = Math.max(0, this.invulnT - dt);
    if (this.barkT > 0) {
      this.barkT -= dt;
      if (this.barkT <= 0) s.bark = null;
    }
    if (this.healLater > 0) {
      this.healAt -= dt;
      if (this.healAt <= 0) {
        this.heal(this.healLater);
        this.healLater = 0;
      }
    }
    if (this.crow !== null && this.crowRate > 0) {
      if (this.crowFullT > 0) {
        // 다 울었다: 잠깐 빛나다 꺼진다
        this.crowFullT -= dt;
        if (this.crowFullT <= 0) {
          this.crow = null;
          this.crowRate = 0;
        }
      } else {
        this.crow = Math.min(1, this.crow + this.crowRate * dt);
        if (this.crow >= 1) this.crowFullT = 0.9;
      }
    }
    s.hpRatio = this.hp;
    s.dead = this.dead;
    s.invuln = this.invuln;
    s.crow = this.crow;
  }
}

/**
 * 바쁜 싸움: 40초 대본. 등장 → 잔 연타 → 중간 피해 → 울음(끊김) → 단계 → 큰 피해 → 울음(완성) → 단계 → 마무리 → 쓰러짐.
 */
export class Script {
  t = 0;
  private i = 0;
  private streams: Array<{ from: number; to: number; every: number; amount: number; acc: number }> = [];
  private readonly events: Array<[number, (b: FakeBoss) => void]> = [
    [0, (b) => b.intro()],
    [2.6, (b) => b.say()],
    [6.4, (b) => b.hit(0.06)],
    [7.1, (b) => b.hit(0.045)],
    [8.0, (b) => b.startCrow(6)],
    [11.4, (b) => b.hit(0.15)],
    [13.2, (b) => b.heal(0.05)],
    [14.5, (b) => b.say()],
    [19.6, (b) => b.startCrow(4.2)],
    [26.6, (b) => b.hit(0.22)],
    [30.5, (b) => b.say()],
    [36.4, (b) => b.kill()],
  ];

  constructor() {
    this.reset();
  }

  reset(): void {
    this.t = 0;
    this.i = 0;
    this.streams = [
      { from: 3.0, to: 6.0, every: 0.09, amount: 0.0042, acc: 0 },
      { from: 8.2, to: 11.2, every: 0.35, amount: 0.012, acc: 0 },
      { from: 15.0, to: 19.0, every: 0.4, amount: 0.02, acc: 0 },
      { from: 17.0, to: 18.0, every: 0.07, amount: 0.004, acc: 0 },
      { from: 20.0, to: 23.8, every: 0.5, amount: 0.006, acc: 0 },
      { from: 24.6, to: 26.2, every: 0.3, amount: 0.03, acc: 0 },
      { from: 28.0, to: 34.5, every: 0.12, amount: 0.006, acc: 0 },
      { from: 32.0, to: 34.0, every: 0.6, amount: 0.04, acc: 0 },
    ];
  }

  update(b: FakeBoss, dt: number): void {
    this.t += dt;
    while (this.i < this.events.length && this.events[this.i]![0] <= this.t) {
      this.events[this.i]![1](b);
      this.i++;
    }
    for (const st of this.streams) {
      if (this.t < st.from || this.t > st.to) continue;
      st.acc += dt;
      while (st.acc >= st.every) {
        st.acc -= st.every;
        b.hit(st.amount);
      }
    }
    if (this.t >= 40) {
      this.reset();
    }
  }
}
