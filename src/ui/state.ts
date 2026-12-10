/**
 * 화면 틀의 상태(어느 장을 펴 놓았는가). 판 안의 상태는 게임 쪽 신호가 갖는다.
 */
import { signal } from '@preact/signals';

export type HubTab = 'depart' | 'home' | 'codex' | 'feats' | 'settings' | 'lobby';
export const HUB_TABS: readonly HubTab[] = ['depart', 'home', 'codex', 'feats', 'settings', 'lobby'];

/** 굴에서 펴 놓은 장 */
export const hubTab = signal<HubTab>('depart');

export type CodexTab = 'guests' | 'tools' | 'skills' | 'cards' | 'sets' | 'hens' | 'bosses' | 'tales' | 'words';
export const CODEX_TABS: readonly CodexTab[] = ['guests', 'tools', 'skills', 'cards', 'sets', 'hens', 'bosses', 'tales', 'words'];

/** 도감에서 펴 놓은 갈래와 고른 것 */
export const codexTab = signal<CodexTab>('guests');
export const codexPick = signal<string | null>(null);

/** 굴의 한 장으로 곧장 간다 (제목 화면의 설정·함께하기 등) */
export function openHub(tab: HubTab): void {
  hubTab.value = tab;
}

/** 출발 장에서 고른 밤의 방식. 저장에는 남기지 않는다(굴을 나가면 이야기로 돌아온다) */
export const departMode = signal<'story' | 'endless' | 'daily'>('story');

export type SettingsGroup = 'sound' | 'screen' | 'play' | 'keys' | 'name' | 'save';

/** 설정에서 펴 놓은 갈래 */
export const settingsGroup = signal<SettingsGroup>('sound');
