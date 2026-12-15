/**
 * 소리 등록소.
 * src/audio/sounds/ 아래 파일에서 defineSound(이름, 조리법) 을 부르면 게임에 들어간다.
 * 목록 파일은 없다(sounds/index.ts 가 폴더를 통째로 읽는다).
 */
import type { InstrumentDef, NoteSpec, Recipe, SoundDef, SoundOpts } from './recipe';

const sounds = new Map<string, SoundDef>();
const instruments = new Map<string, InstrumentDef>();

/** 소리 하나를 등록한다. 이름은 영문 소문자·숫자·밑줄 */
export function defineSound(name: string, recipe: Recipe, opts: SoundOpts = {}): SoundDef {
  if (!/^[a-z][a-z0-9_]*$/.test(name)) throw new Error(`[소리] 이름은 영문 소문자로 시작한다: "${name}"`);
  if (!(recipe.level > 0 && recipe.level <= 1)) throw new Error(`[소리] ${name}: level 은 0 보다 크고 1 이하`);
  const def: SoundDef = { ...opts, name, recipe };
  sounds.set(name, def);
  return def;
}

/** 음높이와 길이를 받아 조리법을 내놓는 악기(뜯는 줄, 피리) */
export function defineInstrument(name: string, note: (spec: NoteSpec) => Recipe): InstrumentDef {
  const def: InstrumentDef = { name, note };
  instruments.set(name, def);
  return def;
}

export const findSound = (name: string): SoundDef | undefined => sounds.get(name);
export const findInstrument = (name: string): InstrumentDef | undefined => instruments.get(name);
export const soundNames = (): string[] => [...sounds.keys()].sort();
export const instrumentNames = (): string[] => [...instruments.keys()].sort();
export const allSounds = (): SoundDef[] => [...sounds.values()];
