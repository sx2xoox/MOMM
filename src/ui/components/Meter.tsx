interface Props {
  value: number;
  max: number;
  /** ink 먹(기본) · seal 주사 · gardenia 치자(주울 것) · jade 옥(밤손님의 것) */
  tone?: 'ink' | 'seal' | 'gardenia' | 'jade';
  size?: 'sm' | 'md';
  /** 읽어 줄 이름 */
  label: string;
  class?: string;
}

/**
 * 붓으로 그은 한 획이 차오르는 막대. 끝은 붓이 들린 자리처럼 비스듬하다.
 */
export function Meter({ value, max, tone = 'ink', size = 'md', label, class: cls }: Props) {
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <span class={`meter meter--${tone} meter--${size} ${cls ?? ''}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)}>
      <span class="meter__fill" style={{ width: `${(ratio * 100).toFixed(2)}%` }} />
    </span>
  );
}
