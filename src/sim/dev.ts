/**
 * 개발 중에만 내는 경고. 같은 key 는 한 번만 말한다. 배포판에서는 조용하다(던지지도 않는다).
 * 시뮬레이션은 화면을 모르니 console 로만 알린다.
 */
const said = new Set<string>();

export function isDev(): boolean {
  try {
    return import.meta.env?.DEV === true;
  } catch {
    return false;
  }
}

export function devWarn(key: string, message: string, err?: unknown): void {
  if (!isDev() || said.has(key)) return;
  said.add(key);
  if (err !== undefined) console.warn(message, err);
  else console.warn(message);
}
