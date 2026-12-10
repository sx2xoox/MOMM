/**
 * 화면 틀에서 쓰는 작은 표식. 전부 손으로 그은 획이다(아이콘 세트 없음).
 * 24×24 칸에 그리고 currentColor 를 먹색으로 쓴다.
 */
import { hash01 } from '@/core/math';

export type GlyphName =
  | 'feather'
  | 'egg'
  | 'eye'
  | 'lock'
  | 'plus'
  | 'minus'
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'cross'
  | 'ring'
  | 'paw'
  | 'gwang';

interface Props {
  name: GlyphName;
  class?: string;
  /** 읽어 줄 이름. 없으면 장식으로 본다 */
  label?: string;
}

const STROKE = { fill: 'none', stroke: 'currentColor', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;

function body(name: GlyphName) {
  switch (name) {
    case 'feather':
      return (
        <>
          <path d="M19.6 3.2c-6.4.5-11.3 4-13.3 9.6-.6 1.7-.7 3.3-.4 4.6l2.3-.5 1.9 1.7c5.300-1.200 9-5.800 9.800-11.300.2-1.500.100-2.900-.3-4.100Z" fill="var(--c-gardenia)" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
          <path d="M16.6 6.6C12.400 9.400 8 14.200 3.600 21" {...STROKE} stroke-width="1.5" />
          <path d="M11.2 9.300l.5 3M8.400 12.600l.3 2.600" {...STROKE} stroke-width="1.1" />
        </>
      );
    case 'egg':
      return (
        <>
          <path d="M12 2.800c3.600 0 7 5.400 7 10.300 0 4.500-3 7.900-7 7.900s-7-3.400-7-7.900c0-4.900 3.400-10.300 7-10.300Z" fill="var(--c-gardenia)" stroke="currentColor" stroke-width="1.6" />
          <path d="M8.300 9.600c.6-1.800 1.600-3.200 2.800-4" {...STROKE} stroke-width="1.3" stroke="var(--c-gardenia-lit)" />
        </>
      );
    case 'eye':
      return (
        <>
          <path d="M2.400 12.300C5 7.900 8.400 5.700 12.100 5.700c3.700 0 7 2.200 9.500 6.400-2.600 4.300-5.900 6.300-9.500 6.300-3.700 0-7.100-2-9.700-6.100Z" {...STROKE} stroke-width="1.7" />
          <path d="M12 8.200c.9 1.100 1.400 2.400 1.400 3.900s-.5 2.800-1.400 3.900c-.9-1.100-1.400-2.400-1.400-3.900s.5-2.800 1.400-3.900Z" fill="currentColor" />
        </>
      );
    case 'lock':
      // 가로로 긴 옛 자물쇠: 통 하나, 위로 지나가는 비녀
      return (
        <>
          <path d="M4.200 8.200V5.600h15.600v2.600" {...STROKE} stroke-width="1.7" />
          <path d="M5.800 9.300h12.500l1.400 1.700v5.100l-1.400 1.800H5.800l-1.500-1.800V11l1.500-1.700Z" fill="currentColor" />
          <path d="M11 12.200h2.200M12.100 12.200v2.900" stroke="var(--c-paper-lit)" stroke-width="1.5" stroke-linecap="round" fill="none" />
        </>
      );
    case 'plus':
      return <path d="M4 12.400c5.200-.6 10.600-.7 16-.2M12.300 3.800c-.5 5.400-.5 10.800-.1 16.300" {...STROKE} stroke-width="2.600" />;
    case 'minus':
      return <path d="M4 12.400c5.200-.6 10.600-.7 16-.2" {...STROKE} stroke-width="2.600" />;
    case 'up':
      return <path d="M4.600 15.300C7.300 12.700 9.700 10 12 7c2.200 3 4.600 5.700 7.400 8.300" {...STROKE} stroke-width="2.600" />;
    case 'down':
      return <path d="M4.600 8.700C7.300 11.300 9.700 14 12 17c2.200-3 4.600-5.700 7.400-8.300" {...STROKE} stroke-width="2.600" />;
    case 'left':
      return <path d="M15.300 4.600C12.700 7.300 10 9.700 7 12c3 2.200 5.700 4.600 8.300 7.400" {...STROKE} stroke-width="2.600" />;
    case 'right':
      return <path d="M8.700 4.600C11.300 7.300 14 9.700 17 12c-3 2.200-5.700 4.600-8.300 7.400" {...STROKE} stroke-width="2.600" />;
    case 'cross':
      return <path d="M5 5.300c4.300 4.400 8.900 9 14 13.500M19 5c-4.600 4.600-9.300 9.300-14 14.200" {...STROKE} stroke-width="2.500" />;
    case 'ring':
      // 붓으로 한 번에 돌린 동그라미. 끝이 조금 겹친다
      return <path d="M13.600 4.100C8.500 3.200 4 6.900 3.800 12c-.2 4.800 3.600 8.500 8.300 8.400 4.700-.1 8.300-3.900 8-8.600-.2-3.900-3-7.100-7-7.900" {...STROKE} stroke-width="2.400" />;
    case 'paw':
      return (
        <g fill="currentColor">
          <ellipse cx="6.600" cy="10.200" rx="1.900" ry="2.600" transform="rotate(-22 6.600 10.200)" />
          <ellipse cx="10.500" cy="6.400" rx="1.900" ry="2.700" transform="rotate(-8 10.500 6.400)" />
          <ellipse cx="14.900" cy="6.700" rx="1.900" ry="2.700" transform="rotate(10 14.900 6.700)" />
          <ellipse cx="18.300" cy="10.900" rx="1.800" ry="2.500" transform="rotate(26 18.300 10.900)" />
          <path d="M12.300 11.500c3 0 5.400 2.700 5.400 5.300 0 2-1.700 3.200-3.300 2.600-1.400-.5-2.800-.5-4.200 0-1.600.6-3.300-.6-3.300-2.600 0-2.600 2.400-5.300 5.400-5.300Z" />
        </g>
      );
    case 'gwang':
      // 光 — 여섯 획
      return (
        <g {...STROKE} stroke-width="2.500" stroke-linecap="square">
          <path d="M12 2.800v5.800" />
          <path d="M6.300 4.300l1.900 3.700" />
          <path d="M17.700 4.300l-1.900 3.700" />
          <path d="M3.300 10.800h17.400" />
          <path d="M9.400 11c0 4.600-1.500 7.800-5.900 10" />
          <path d="M14.600 11v7.600c0 1.700.8 2.300 2.500 2.300h1.600c1.600 0 2.100-.8 2.100-2.700" />
        </g>
      );
  }
}

export function Glyph({ name, class: cls, label }: Props) {
  return (
    <svg class={`glyph ${cls ?? ''}`} viewBox="0 0 24 24" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'}>
      {body(name)}
    </svg>
  );
}

/** 正 자로 세는 표. 다섯이 차면 한 글자가 된다. */
const JEONG = ['M4.500 5.300h15', 'M12 5.300v13.400', 'M12 12h6', 'M7.300 11.300v7.400', 'M3.300 18.900h17.400'];

export function Tally({ count, class: cls }: { count: number; class?: string }) {
  const n = Math.max(0, Math.floor(count));
  const groups: number[] = [];
  for (let left = n; left > 0; left -= 5) groups.push(Math.min(5, left));
  return (
    <span class={`tally ${cls ?? ''}`} role="img" aria-label={String(n)}>
      {groups.map((g, i) => (
        <svg key={i} viewBox="0 0 24 24" aria-hidden="true">
          {JEONG.slice(0, g).map((d) => (
            <path key={d} d={d} fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="square" />
          ))}
        </svg>
      ))}
    </span>
  );
}

/** 어미(魚尾): 옛 책 판심의 물고기 꼬리 표식. 제목 위아래와 고른 것 옆에 찍는다. */
export function Fishtail({ flip = false, class: cls }: { flip?: boolean; class?: string }) {
  return (
    <svg class={`fishtail ${cls ?? ''}`} viewBox="0 0 24 16" aria-hidden="true" style={flip ? { transform: 'scaleY(-1)' } : undefined}>
      <path d="M0 0h24v15.600L12 6.200 0 15.600Z" fill="currentColor" />
    </svg>
  );
}

/**
 * 먹 얼룩. 아직 만나지 못한 것 자리에 떨어져 있다. seed 마다 모양이 다르다.
 */
export function blotPath(seed: number): string {
  const n = 11;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (hash01(seed * 31 + i) - 0.5) * 0.3;
    const r = 30 + hash01(seed * 17 + i * 7) * 13 - (i % 3 === 0 ? 5 : 0);
    pts.push([50 + Math.cos(a) * r, 50 + Math.sin(a) * r * 0.92]);
  }
  // 점들 사이를 부드럽게 잇는다(중점을 지나는 2차 곡선)
  const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const f = (v: number): string => v.toFixed(1);
  const start = mid(pts[n - 1]!, pts[0]!);
  let d = `M${f(start[0])} ${f(start[1])}`;
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    const m = mid(p, pts[(i + 1) % n]!);
    d += `Q${f(p[0])} ${f(p[1])} ${f(m[0])} ${f(m[1])}`;
  }
  return `${d}Z`;
}

export function Blot({ seed, class: cls }: { seed: number; class?: string }) {
  const drops = [0, 1, 2].map((i) => {
    const a = hash01(seed * 53 + i) * Math.PI * 2;
    const r = 44 + hash01(seed * 59 + i) * 4;
    return { cx: 50 + Math.cos(a) * r, cy: 50 + Math.sin(a) * r * 0.92, r: 1.4 + hash01(seed * 61 + i) * 2.4 };
  });
  return (
    <svg class={`blot ${cls ?? ''}`} viewBox="0 0 100 100" aria-hidden="true">
      <path d={blotPath(seed)} fill="currentColor" />
      {drops.map((c, i) => (
        <circle key={i} cx={c.cx.toFixed(1)} cy={c.cy.toFixed(1)} r={c.r.toFixed(1)} fill="currentColor" />
      ))}
    </svg>
  );
}
