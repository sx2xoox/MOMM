/**
 * 개발용 견본 콘텐츠. 화면이 빽빽할 때의 모습을 볼 때만 등록한다(주소에 ?fill=1 또는 ?fixtures, 개발 서버에서만).
 * 빌드에는 들어가지 않는다. 진짜 콘텐츠는 src/content 에 있고, 견본은 진짜를 덮어쓰지 않는다
 * (같은 id 가 이미 있으면 그 견본은 건너뛴다).
 *  ?fill=1        고르게 채운 견본: 패 40장, 밤손님 8자리, 연장 17, 재주 12, 살림 12 …
 *  ?fixtures=1    종류마다 견본을 하나씩만
 *  ?fixtures=100  종류마다 백 개쯤 (목록이 넘칠 때의 모습)
 */
import { MOTIFS, motifInfo } from '@/render/icons';
import { P } from '@/render/palette';
import type { ChickenLook } from '@/render/look';
import { Achievements, Bosses, Cards, Characters, Enemies, Lores, MetaUpgrades, Mutators, Sets, Skills, Stories, Weapons } from '@/sim/registry';
import type { Registry } from '@/sim/registry';
import type { CardRank, Element, EnemyTier, LText, Suit, WeaponLevel } from '@/sim/types';

const ko = (s: string): LText => ({ ko: s });
const noop = (): void => {};
const LV: [WeaponLevel, WeaponLevel, WeaponLevel, WeaponLevel] = [
  { desc: ko('피해가 는다.') },
  { desc: ko('한 발 더 나간다.') },
  { desc: ko('더 빨리 쏜다.') },
  { desc: ko('닭 하나를 더 꿰뚫는다.') },
];

const GUESTS: Array<[string, string, string, string, string, string, string, string[], string?]> = [
  ['jokjebi', '족제비', '닭장 단골', '닭장 문이 열려 있으면 들어간다.', '닫혀 있어도 들어간다.', 'saechong', '잰걸음', ['hwal', 'solip']],
  ['yeou', '여우', '구슬 가진 것', '재주를 부리는 데는 따를 것이 없다.', '구슬을 누가 줬는지는 말하지 않는다.', 'yeouguseul', '홀림', ['buchae']],
  ['bueongi', '부엉이', '소리 없는 것', '멀리서 한 발. 두 발은 쏘지 않는다.', '날개 소리를 들은 닭은 없다.', 'hwal', '밤눈', ['godeureum']],
  ['sak', '삵', '발톱', '가까이 붙어서 끝낸다.', '피를 보면 기운이 난다.', 'ttakchong', '피 냄새', ['nat'], 'a.usurp'],
  ['dokkaebi', '도깨비', '씨름꾼', '맞아도 웃는다. 때리면 더 웃는다.', '씨름에서 진 적이 없다고 한다.', 'buk', '배짱', ['tteokme'], 'a.boss1'],
  ['neoguri', '너구리', '덫 놓는 것', '싸움은 덫과 동무들이 한다.', '저는 뒤에서 등잔을 든다.', 'deungjan', '덫 놓기', [], 'a.runs10'],
  ['dukkeobi', '두꺼비', '독 품은 것', '느리다. 지나간 자리가 남는다.', '삼키면 안 되는 것을 닭이 삼킨다.', 'meokmul', '독 웅덩이', [], 'a.depth1'],
  ['horangi', '호랑이', '담배 피우던 것', '옛날 얘기에 나오는 그 호랑이다.', '한 대 피우고 나면 한 방이 나온다.', 'dambaetdae', '한 대', [], 'a.win5'],
];

const TOOLS: Array<[string, string, Element, string]> = [
  ['saechong', '새총', 'phys', '조약돌 한 발. 빠르고 곧다.'],
  ['hwal', '활', 'phys', '모아서 쏜다. 꿰뚫는다.'],
  ['ttakchong', '딱총', 'phys', '가까이서 여러 알이 퍼진다.'],
  ['hwaseung', '화승총', 'fire', '느리다. 한 발이 아주 세다.'],
  ['buchae', '부채', 'wind', '칼바람이 넓게 나가 밀어낸다.'],
  ['bangul', '방울', 'moon', '울리면 고리가 퍼진다.'],
  ['yeopjeon', '엽전 꾸러미', 'phys', '던진 엽전이 튕겨 다닌다.'],
  ['solip', '솔잎 다발', 'poison', '아주 빠르게 쏟아지는 바늘.'],
  ['dokkaebibul', '도깨비불 등', 'fire', '느린 불덩이가 닭을 쫓아간다.'],
  ['buk', '북', 'phys', '앞을 크게 친다. 멀리 밀어낸다.'],
  ['meokmul', '먹물통', 'shadow', '뿌린 자리에 먹물이 고인다.'],
  ['godeureum', '고드름', 'frost', '서리 창. 맞으면 언다.'],
  ['tteokme', '떡메', 'moon', '떡을 던져 올려 내리찍는다.'],
  ['nat', '낫', 'wind', '던지면 돌아온다.'],
  ['yeouguseul', '여우구슬', 'shadow', '구슬이 나갔다 돌아온다.'],
  ['deungjan', '등잔', 'fire', '기름을 던져 불바다를 만든다.'],
  ['dambaetdae', '담뱃대', 'poison', '연기 뭉치가 퍼지며 머문다.'],
];

const SKILLS: Array<[string, string, Element, string, number]> = [
  ['jwibul', '쥐불놀이', 'fire', '불 깡통이 둘레를 돈다.', 0],
  ['jegi', '제기차기', 'phys', '제기가 닭 사이를 튕겨 다닌다.', 4],
  ['paengi', '팽이치기', 'wind', '팽이가 돌며 닭을 밀어낸다.', 9],
  ['yut', '윷놀이', 'moon', '윷가락 넷을 던진다. 모가 나면 크다.', 6],
  ['yeon', '연날리기', 'wind', '연줄에 닿은 닭이 베인다.', 7],
  ['neol', '널뛰기', 'phys', '뛰어올라 내려찍는다.', 11],
  ['tuho', '투호', 'frost', '화살이 꽂힌 자리가 언다.', 5],
  ['ttakji', '딱지치기', 'shock', '딱지를 내리쳐 벼락을 부른다.', 8],
  ['gonggi', '공기놀이', 'phys', '돌 다섯이 차례로 떨어진다.', 5],
  ['ganggang', '강강술래', 'moon', '고리가 넓어졌다 좁아진다.', 12],
  ['sumba', '숨바꼭질', 'shadow', '그림자 분신이 닭을 부른다.', 14],
  ['bulkkot', '불꽃놀이', 'fire', '불씨가 솟아 닭 위로 쏟아진다.', 10],
];

const SUITS: Suit[] = ['fire', 'frost', 'shock', 'poison', 'shadow', 'moon', 'wind', 'luck'];
const RANKS: CardRank[] = ['pi', 'pi', 'tti', 'kkut', 'gwang'];
const CARD_NAMES: Record<Suit, string[]> = {
  fire: ['부싯깃', '불씨 단지', '횃불', '화로', '도깨비불'],
  frost: ['살얼음', '눈 결정', '언 잎', '얼음 방울', '한겨울 달'],
  shock: ['정전기', '먹구름', '갈라진 가지', '천둥 북', '마른 벼락'],
  poison: ['가시덩굴', '독버섯', '호리병 약', '두꺼비 침', '독니'],
  shadow: ['먹 얼룩', '그림자 조각', '까마귀 깃', '탈', '개기일식'],
  moon: ['초승달', '물때', '송편', '거울', '방아 찧는 토끼'],
  wind: ['갈대', '바람개비', '깃발', '방패연', '돌개바람'],
  luck: ['엽전 한 닢', '홍시', '복주머니', '까치', '매듭'],
};
const CARD_DESC: Record<CardRank, string> = {
  pi: '맞힌 닭이 조금 더 아파한다.',
  tti: '대장닭을 잡으면 재주가 한 번 더 나간다.',
  kkut: '회피 뒤 첫 발이 꿰뚫는다.',
  gwang: '울음을 끊으면 둘레의 닭이 쓰러진다.',
};

const HENS: Array<[string, string, string, EnemyTier, ChickenLook, string[]?]> = [
  ['byeongari', '병아리', '혼자서는 아무것도 아니다. 혼자 오는 일이 없다.', 'fodder', { body: 'chick', size: 16, palette: { body: P.chick }, eye: 'dot', beak: 'short' }, ['어미를 본 병아리는 없다.', '그래도 줄은 맞춰 다닌다.']],
  ['amtak', '암탉', '쪼는 것밖에 모른다. 그걸 아주 잘한다.', 'grunt', { body: 'hen', size: 28, palette: { body: P.henWhite }, comb: 'single', tail: 'stub', wattle: true }],
  ['jangdak', '장닭', '목청이 좋다. 그게 문제다.', 'grunt', { body: 'rooster', size: 38, palette: { body: P.henRust, tail: P.henBlack }, comb: 'crown', tail: 'sickle', wattle: true, eye: 'angry' }, ['새벽마다 제일 먼저 일어난다.']],
  ['ssaumdak', '싸움닭', '물러설 줄 모른다. 배운 적이 없다.', 'heavy', { body: 'tall', size: 44, palette: { body: P.henBlack }, comb: 'spike', tail: 'long', eye: 'crazed', beak: 'hook' }],
  ['tongdak', '통닭', '머리가 없다. 그래도 길은 안다.', 'grunt', { body: 'roast', size: 30, palette: { body: P.batter }, pattern: 'batter' }],
  ['ppyeodak', '뼈닭', '살은 누가 먹었는지 묻지 않는다.', 'grunt', { body: 'bone', size: 30, palette: { body: P.bone }, eye: 'hollow', comb: 'none' }],
  ['aldak', '알닭', '아직 덜 나왔다. 나올 생각이 없다.', 'fodder', { body: 'egg', size: 20, palette: { body: P.henCream }, eye: 'sleepy' }],
  ['ssiamtak', '씨암탉', '느리다. 지나가려면 돌아가야 한다.', 'heavy', { body: 'fat', size: 52, palette: { body: P.henBrown }, comb: 'rose', tail: 'fan', wattle: true }],
  ['ureumdak', '울음닭', '운다. 다 울기 전에 끝내야 한다.', 'grunt', { body: 'rooster', size: 36, palette: { body: P.henGrey }, comb: 'flame', tail: 'sickle', wattle: true }],
  ['dalgyalgwi', '달걀귀', '얼굴이 없다. 그런데 쳐다본다.', 'elite', { body: 'ghost', size: 56, palette: { body: P.henWhite }, eye: 'none', comb: 'none' }],
];

const BOSSES: Array<[string, string, string, 0 | 1 | 2 | 3 | 4 | 5, string, ChickenLook]> = [
  ['saebyeokjabi', '새벽잡이', '초경의 문지기', 1, '마당의 장닭. 돌진과 울음.', { body: 'rooster', size: 120, palette: { body: P.henRust, tail: P.henBlack }, comb: 'crown', tail: 'sickle', wattle: true, eye: 'angry' }],
  ['alhalmeom', '알할멈', '알을 품은 것', 1, '늙은 암탉. 알을 쏟아 낸다.', { body: 'fat', size: 130, palette: { body: P.henCream }, comb: 'droop', tail: 'fan', wattle: true, eye: 'sleepy' }],
  ['banban', '반반', '한 마리 값에 두 마리', 2, '튀긴 쪽이 막고 바른 쪽이 친다. 가끔 바꾼다.', { body: 'hen', size: 118, palette: { body: P.glaze, wing: P.cinnabar, tail: P.persimmon, mark: P.batter }, comb: 'single', wattle: true, tail: 'fan', eye: 'crazed', beak: 'short', pattern: 'glaze', gait: 0.8 }],
  ['gamasot', '가마솥', '끓어 넘치는 솥', 2, '닭을 삶던 솥이다. 이제는 닭 편이다.', { body: 'fat', size: 170, palette: { body: P.henBlack, wing: P.ashDark, tail: P.ashDark, mark: P.cinnabar }, comb: 'none', tail: 'none', eye: 'glow', beak: 'none', pattern: 'charred', aura: { kind: 'glow', color: P.persimmon }, gait: 0.1 }],
  ['dalgyalgwisin', '달걀귀신', '얼굴 없는 어미', 3, '사라졌다 나타난다.', { body: 'ghost', size: 140, palette: { body: P.henWhite }, eye: 'none', comb: 'none' }],
  ['huindak', '흰닭', '계림의 주인', 4, '흰 깃이 폭풍처럼 분다.', { body: 'rooster', size: 150, palette: { body: P.white, tail: P.henWhite }, comb: 'rose', tail: 'long', wattle: true, eye: 'glow' }],
  ['ogol', '오골', '검은 닭 검객', 4, '베고 사라진다.', { body: 'tall', size: 140, palette: { body: P.henBlack }, comb: 'spike', tail: 'sickle', eye: 'closed', beak: 'hook' }],
  ['cheotdak', '첫닭', '가장 먼저 우는 닭', 5, '이 닭이 울면 밤이 끝난다.', { body: 'rooster', size: 200, palette: { body: P.dawn, tail: P.persimmon }, comb: 'flame', tail: 'flame', wattle: true, eye: 'glow' }],
  ['eomi', '어미', '해를 품은 것', 0, '아무도 본 적이 없다고들 한다.', { body: 'fat', size: 220, palette: { body: P.dawnHot }, comb: 'crown', tail: 'fan', eye: 'closed' }],
];

const UPGRADES: Array<[string, string, string, number, [number, number], string?, ('feathers' | 'eggs')?]> = [
  ['m.hp', '든든한 속', '체력이 는다.', 5, [0, 1]],
  ['m.dmg', '매운 손', '피해가 는다.', 5, [0, 3]],
  ['m.speed', '잰 발', '걸음이 빨라진다.', 3, [1, 0], 'm.hp'],
  ['m.regen', '아랫목', '길목마다 체력이 조금 돌아온다.', 3, [1, 2], 'm.hp'],
  ['m.crit', '눈썰미', '치명타가 잦아진다.', 5, [1, 4], 'm.dmg'],
  ['m.pick', '긴 팔', '더 멀리서 줍는다.', 3, [2, 0], 'm.speed'],
  ['m.reroll', '두 번째 패', '다시 뽑기가 한 번 는다.', 2, [2, 2], 'm.regen'],
  ['m.skill', '손재주', '재주가 더 자주 나간다.', 5, [2, 4], 'm.crit'],
  ['m.revive', '아홉 목숨', '한 판에 한 번 다시 일어난다.', 1, [3, 1], 'm.reroll', 'eggs'],
  ['m.coin', '쌈짓돈', '엽전을 들고 시작한다.', 3, [3, 3], 'm.reroll'],
  ['m.choice', '넷째 패', '고를 것이 하나 더 나온다.', 1, [4, 2], 'm.revive', 'eggs'],
  ['m.luck', '까치 소리', '귀한 패가 조금 더 나온다.', 5, [4, 4], 'm.coin'],
];

const FEATS: Array<[string, string, string, string, number, number, boolean?]> = [
  ['a.first', '첫 밤', '한 판을 끝까지 다녀온다.', 'runs', 1, 20],
  ['a.usurp', '찬탈', '대장닭을 100마리 잡는다.', 'usurps', 100, 60],
  ['a.boss1', '문지기 넘기', '우두머리를 처음 쓰러뜨린다.', 'bossKills', 1, 80],
  ['a.runs10', '단골', '열 판을 다녀온다.', 'runs', 10, 60],
  ['a.depth1', '한 걸음 더', '깊이 1에서 밤을 지킨다.', 'max:depthWon', 1, 120],
  ['a.win5', '다섯 밤', '밤을 다섯 번 지킨다.', 'wins', 5, 200],
  ['a.kills', '만 마리', '닭을 10000마리 잡는다.', 'kills', 10000, 150],
  ['a.crow', '조용히', '울음을 500번 끊는다.', 'crowCuts', 500, 150],
  ['a.kills2', '십만 마리', '닭을 100000마리 잡는다.', 'kills', 100000, 400],
  ['a.depth5', '깊은 밤', '깊이 5에서 밤을 지킨다.', 'max:depthWon', 5, 300],
  ['a.hidden1', '어미를 보았다', '어미를 쓰러뜨린다.', 'boss:eomi', 1, 500, true],
  ['a.hidden2', '안 맞고 넷', '우두머리 넷을 안 맞고 잡는다.', 'max:noHitBoss', 4, 500, true],
];

const WHIMS: Array<[string, string, string, number]> = [
  ['w.fast', '성질 급한 닭', '닭이 더 빨리 걷는다.', 0.2],
  ['w.crow', '목청 좋은 밤', '울음이 더 빨리 찬다.', 0.25],
  ['w.glass', '유리 몸', '체력이 절반이다. 피해는 곱절이다.', 0.3],
  ['w.poor', '빈 쌈지', '엽전이 덜 떨어진다.', 0.15],
  ['w.heirs', '줄줄이 대장', '물려받은 대장닭이 수식어를 하나 더 단다.', 0.35],
  ['w.rich', '풍년', '낟알이 더 떨어진다.', -0.2],
];

const DEPTHS = ['닭이 조금 더 버틴다.', '대장닭이 더 자주 나온다.', '울음이 빨라진다.', '홍시가 덜 떨어진다.', '우두머리가 더 버틴다.'];

/** 목록을 n 개로 맞춘다. 모자라면 번호를 붙여 불리고, 남으면 자른다. */
function fit<T extends unknown[] | []>(list: T[], n: number, rename: (row: T, i: number) => NoInfer<T>): T[] {
  if (n <= 0) return list;
  if (n <= list.length) return list.slice(0, n);
  const out = [...list];
  for (let i = list.length; i < n; i++) out.push(rename(list[i % list.length]!, i));
  return out;
}

/** 진짜 콘텐츠가 이미 쓰는 id 는 건드리지 않는다 */
function add<T extends { id: string }>(reg: Registry<T>, def: T): void {
  if (!reg.has(def.id)) reg.define(def);
}

/** 견본의 짧은 이름 → 도안 이름 (도안은 src/render/icons, 목록은 docs/plan/motifs.md) */
const MOTIF_FOR: Record<string, string> = {
  neol: 'neolttwigi',
  ganggang: 'ganggangsullae',
  sumba: 'sumbakkokjil',
  regen: 'den',
  skill: 'jwibul',
  revive: 'talisman',
  choice: 'yut',
};
const motifOf = (key: string): string => MOTIF_FOR[key] ?? key;

export function registerFixtures(count = 0): void {
  const n = count;
  const tag = (i: number): string => String(i + 1);

  for (const [id, name, desc, counter, gte, feathers, hidden] of fit(FEATS, n, (r, i) => [`${r[0]}.${tag(i)}`, `${r[1]} ${tag(i)}`, r[2], r[3], r[4] * (i + 1), r[5], r[6]])) {
    add(Achievements, { id, name: ko(name), desc: ko(desc), hidden: !!hidden, goal: { counter, gte }, reward: { feathers } });
  }

  for (const [id, name, element, desc] of fit(TOOLS, n, (r, i) => [`${r[0]}${tag(i)}`, `${r[1]} ${tag(i)}`, r[2], r[3]])) {
    add(Weapons, {
      id,
      name: ko(name),
      desc: ko(desc),
      detail: [ko('피해 12 · 초당 2.4발'), ko('사거리 480')],
      element,
      icon: { motif: motifOf(id.replace(/\d+$/, '')) },
      held: id,
      rate: 2.4,
      levels: LV,
      awaken: { requires: 'c.fire.4', name: ko('불붙은 ' + name), desc: ko('맞힌 자리가 타오른다.') },
      unlock: ['hwaseung', 'bangul', 'godeureum'].includes(id) ? 'a.win5' : undefined,
      fire: noop,
    });
  }

  for (const [id, name, element, desc, cooldown] of fit(SKILLS, n, (r, i) => [`${r[0]}${tag(i)}`, `${r[1]} ${tag(i)}`, r[2], r[3], r[4]])) {
    add(Skills, {
      id: `s.${id}`,
      name: ko(name),
      desc: ko(desc),
      detail: [ko('피해 8 · 맞힌 닭에게 화상 3초'), ko('단계마다 하나씩 는다.')],
      element,
      icon: { motif: motifOf(id.replace(/\d+$/, '')) },
      cooldown,
      levels: LV,
      unlock: id === 'bulkkot' ? 'a.depth5' : undefined,
    });
  }

  const perSuit = n > 0 ? Math.max(1, Math.ceil(n / SUITS.length)) : 5;
  let made = 0;
  for (const suit of SUITS) {
    // 그 기운의 도안을 돌려 가며 쓴다. 한 바퀴 돌면 변주가 바뀐다
    const pool = MOTIFS.filter((m) => motifInfo(m)?.group === suit);
    for (let i = 0; i < perSuit; i++) {
      if (n > 0 && made >= n) break;
      made++;
      const rank = RANKS[i % RANKS.length]!;
      const base = CARD_NAMES[suit][i % 5]!;
      add(Cards, {
        id: `c.${suit}.${i}`,
        name: ko(i < 5 ? base : `${base} ${i + 1}`),
        desc: ko(CARD_DESC[rank]),
        detail: [ko('피해 +8% (겹칠 때마다)'), ko('화상에 걸린 닭에게는 곱절.')],
        suit,
        rank,
        icon: pool.length > 0 ? { motif: pool[i % pool.length]!, variant: Math.floor(i / pool.length) + (i % 2) } : { motif: suit },
      });
    }
  }

  for (const [i, suit] of fit(SUITS.map((s) => [s] as [Suit]), n, (r) => r).map((r, i) => [i, r[0]] as const)) {
    add(Sets, {
      id: `set.${suit}.${i}`,
      name: ko(['불놀이', '세한', '마른하늘', '오독', '먹칠', '달맞이', '손 없는 날', '고도리'][i % 8]! + (i >= 8 ? ` ${i + 1}` : '')),
      desc: ko('같은 기운의 패 셋이 모이면 선다.'),
      detail: [ko('그 기운의 피해 +20%')],
      need: { suit, count: 3 },
    });
  }

  for (const [id, name, blurb, tier, look, lore] of fit(HENS, n, (r, i) => [`${r[0]}${tag(i)}`, `${r[1]} ${tag(i)}`, r[2], r[3], r[4], r[5]])) {
    add(Enemies, { id, name: ko(name), blurb: ko(blurb), lore: lore?.map(ko), tier, look, hp: 20, speed: 60, radius: 12, touch: 5, xp: 1, move: { kind: 'chase' } });
  }

  for (const [id, name, title, act, blurb, look] of fit(BOSSES, n, (r, i) => [`${r[0]}${tag(i)}`, `${r[1]} ${tag(i)}`, r[2], r[3], r[4], r[5]])) {
    add(Bosses, {
      id,
      name: ko(name),
      title: ko(title),
      act,
      look,
      hp: 2000,
      speed: 80,
      radius: 40,
      touch: 15,
      bar: { paper: P.paperAged, ink: P.cinnabar, seal: '닭', edge: 'ember' },
      phases: [],
      intro: [ko('마당이 조용하다.')],
      blurb: ko(blurb),
      lore: [ko('이 마당에서 가장 먼저 일어난다.'), ko('깨우는 것이 제 일이라고 믿는다.'), ko('누가 시켰는지는 저도 모른다.')],
    });
  }

  for (const [id, name, epithet, b1, b2, weapon, passive, alts, unlock] of fit(GUESTS, Math.min(n, 12), (r, i) => [`${r[0]}${tag(i)}`, `${r[1]} ${tag(i)}`, r[2], r[3], r[4], r[5], r[6], r[7], r[8]])) {
    add(Characters, {
      id,
      name: ko(name),
      epithet: ko(epithet),
      blurb: [ko(b1), ko(b2)],
      rig: id,
      weapon,
      altWeapons: alts,
      passive: { name: ko(passive), desc: ko('회피 뒤 잠깐 걸음이 빨라진다.'), detail: [ko('걸음 +30%, 2초')] },
      active: { name: ko('한바탕'), desc: ko('둘레의 닭을 밀어내고 기절시킨다.'), detail: [ko('재사용 18초 · 기절 1.5초')], cooldown: 18, icon: { motif: 'fist' }, cast: noop },
      dash: { dist: 120, time: 0.18, iframes: 0.25, cooldown: 1.6, charges: 2 },
      unlock,
    });
  }

  for (const [id, name, desc, maxRank, at, req, currency] of fit(UPGRADES, n, (r, i) => [`${r[0]}${tag(i)}`, `${r[1]} ${tag(i)}`, r[2], r[3], [i % 10, Math.floor(i / 10) + 5] as [number, number], undefined, r[6]])) {
    add(MetaUpgrades, {
      id,
      name: ko(name),
      desc: ko(desc),
      detail: [ko('단계마다 +4%')],
      icon: { motif: motifOf(id.replace(/^m\./, '').replace(/\d+$/, '')) },
      maxRank,
      cost: (rank) => (currency === 'eggs' ? 1 + rank : 40 + rank * 35),
      currency: currency ?? 'feathers',
      requires: req ? { id: req, rank: 1 } : undefined,
      at,
    });
  }

  for (const [id, name, desc, bounty] of fit(WHIMS, n, (r, i) => [`${r[0]}${tag(i)}`, `${r[1]} ${tag(i)}`, r[2], r[3]])) {
    add(Mutators, { id, kind: 'whim', name: ko(name), desc: ko(desc), bounty, apply: noop });
  }
  for (let d = 1; d <= 20; d++) {
    add(Mutators, { id: `d.${d}`, kind: 'depth', depth: d, name: ko(`깊이 ${d}`), desc: ko(DEPTHS[(d - 1) % DEPTHS.length]!), apply: noop });
  }

  const lores: Array<[string, string, string[], string, number]> = [
    ['l.crow', '닭이 우는 까닭', ['닭이 울어서 새벽이 오는가.', '새벽이 와서 닭이 우는가.', '물어본 이는 많고, 대답한 닭은 없다.'], 'runs', 1],
    ['l.den', '굴에 대하여', ['굴은 좁다. 그래서 따뜻하다.', '깃털이 쌓이면 조금 넓어진다.'], 'runs', 3],
    ['l.rank', '서열', ['닭은 줄을 선다. 누가 가르친 것도 아닌데.', '맨 앞이 쓰러지면 둘째가 맨 앞이 된다.'], 'usurps', 50],
    ['l.egg', '알무덤', ['깨지 못한 알이 모이는 곳이 있다.', '거기서는 아무도 울지 않는다.'], 'max:act', 3],
    ['l.sun', '해 뜨는 나무', ['동쪽 끝에 뿌리가 붉은 나무가 있다.', '그 가지에 첫닭이 앉는다.'], 'wins', 3],
    ['l.mother', '어미', ['해를 품은 것이 있다고 한다.', '본 이는 돌아오지 않았다.'], 'boss:eomi', 1],
  ];
  for (const [id, title, lines, counter, gte] of fit(lores, n, (r, i) => [`${r[0]}${tag(i)}`, `${r[1]} ${tag(i)}`, r[2], r[3], r[4]])) {
    add(Lores, { id, title: ko(title), lines: lines.map(ko), when: { counter, gte } });
  }
  const stories: Array<[string, string, string[]]> = [
    ['st.intro', 'intro', ['밤에 닭이 울었다. 좋은 징조는 아니다.', '닭이 울면 날이 밝는다.', '날이 밝으면 밤에 사는 것들은 설 자리가 없다.', '그래서 족제비가 굴을 나섰다.']],
    ['st.act2', 'act:2', ['골목에는 기름 냄새가 배어 있다.', '여기 닭들은 한 번 죽었던 닭들이다.']],
    ['st.boss', 'boss:saebyeokjabi', ['새벽잡이가 쓰러졌다.', '마당은 조용해졌고, 동쪽은 아직 어둡다.']],
    ['st.dawn1', 'dawn:1', ['날이 밝았다.', '굴로 돌아와 깃털을 센다. 다음 밤이 있다.']],
    ['st.win1', 'win:1', ['밤을 지켰다.', '그런데 동쪽 하늘 끝이 여전히 붉다.']],
    ['st.yeou', 'char:yeou', ['여우는 닭을 먹으러 가는 게 아니라고 했다.', '아무도 믿지 않았다.']],
  ];
  for (const [id, when, lines] of fit(stories, n, (r, i) => [`${r[0]}${tag(i)}`, r[1], r[2]])) {
    add(Stories, { id, when, lines: lines.map(ko) });
  }
}
