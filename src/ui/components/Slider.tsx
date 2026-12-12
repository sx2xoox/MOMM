import { uiSound } from '../sound';

interface Props {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  label: string;
  /** 값을 글로 (기본: 백분율) */
  format?: (v: number) => string;
  class?: string;
}

const percent = (v: number): string => `${Math.round(v * 100)}%`;

/**
 * 미는 막대. 자 위의 눈금처럼 가는 먹줄 위를 먹 추 하나가 오간다. 좌우 화살표로도 움직인다.
 */
export function Slider({ value, min, max, step, onChange, label, format = percent, class: cls }: Props) {
  const ratio = max > min ? (value - min) / (max - min) : 0;
  return (
    <label class={`slider ${cls ?? ''}`}>
      <span class="slider__label">{label}</span>
      <span class="slider__track" style={{ '--ratio': ratio.toFixed(4) }}>
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          aria-label={label}
          aria-valuetext={format(value)}
          onInput={(ev) => onChange(Number((ev.currentTarget as HTMLInputElement).value))}
          onChange={() => uiSound('tap')}
        />
      </span>
      <span class="slider__value num">{format(value)}</span>
    </label>
  );
}
