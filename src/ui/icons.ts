/**
 * 도안으로 가는 길. 화면은 IconApi(src/render/icons/api.ts)만 알고, 실제 도안은 밖에서 꽂는다(provideIcons).
 * 꽂기 전에는 붓으로 그은 동그라미 하나가 대신 선다.
 */
import { signal } from '@preact/signals';
import { hashString } from '@/core/rng';
import { hash01 } from '@/core/math';
import { P } from '@/render/palette';
import type { IconApi, IconG } from '@/render/icons/api';
import type { IconSpec } from '@/render/look';

/** 붓 동그라미. 도안 이름마다 끊긴 자리와 굵기가 조금씩 다르다. */
function brushCircle(g: IconG, spec: IconSpec, cx: number, cy: number, size: number): void {
  const seed = hashString(spec.motif) + (spec.variant ?? 0) * 31;
  const r = size * 0.3;
  const start = hash01(seed) * Math.PI * 2;
  const sweep = Math.PI * (1.55 + hash01(seed + 1) * 0.3);
  const steps = 28;
  g.save();
  g.lineCap = 'round';
  g.strokeStyle = P.ink;
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps;
    const t1 = (i + 1.15) / steps;
    // 붓이 눌렸다 들리는 굵기
    const press = Math.sin(Math.PI * Math.min(1, t0 * 1.15)) ** 0.6;
    g.lineWidth = Math.max(1, size * (0.035 + 0.075 * press));
    const wob = 1 + (hash01(seed + 7 + i) - 0.5) * 0.05;
    g.beginPath();
    g.arc(cx, cy, r * wob, start + sweep * t0, start + sweep * t1);
    g.stroke();
  }
  g.fillStyle = spec.tint ?? P.inkSoft;
  g.beginPath();
  g.arc(cx, cy, size * 0.075, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

export const fallbackIcons: IconApi = {
  motifs: () => [],
  has: () => false,
  draw: brushCircle,
};

/** 지금 쓰는 도안. 바뀌면 그림이 다시 그려진다. */
export const icons = signal<IconApi>(fallbackIcons);

export function provideIcons(api: IconApi): void {
  icons.value = api;
}
