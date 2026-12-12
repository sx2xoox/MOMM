/**
 * 모든 소리를 구워서 잰다. 들을 수 없는 자리에서 소리가 망가지지 않았는지 지킨다.
 *  AUDIO_REPORT=/tmp/표.txt npx vitest run tests/audio/render.test.ts   → 잰 값을 그 파일에 적는다
 *  AUDIO_ONLY='^crow' 로 이름을 고를 수 있다
 */
import { appendFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import '@/audio/sounds';
import { fft, measure } from '@/audio/dsp/analyze';
import { renderRecipe } from '@/audio/dsp/render';
import { allSounds, findInstrument, instrumentNames } from '@/audio/registry';

const report = process.env.AUDIO_REPORT ?? '';
if (report) writeFileSync(report, '');
const only = process.env.AUDIO_ONLY ? new RegExp(process.env.AUDIO_ONLY) : null;

function row(name: string, m: ReturnType<typeof measure>, ms: number, stereo: boolean): string {
  return [
    name.padEnd(22),
    m.peak.toFixed(2).padStart(5),
    m.loud.toFixed(1).padStart(7),
    m.dur.toFixed(2).padStart(6),
    String(Math.round(m.centroid)).padStart(6),
    String(m.onsets).padStart(4),
    m.bands.map((b) => String(Math.round(b * 100)).padStart(3)).join(''),
    (stereo ? 'st' : 'mo').padStart(3),
    ms.toFixed(0).padStart(5),
  ].join(' ');
}

describe('소리 굽기', () => {
  const sounds = allSounds().filter((s) => !only || only.test(s.name));

  it('소리가 등록돼 있다', () => {
    expect(allSounds().length).toBeGreaterThanOrEqual(70);
  });

  it('모든 소리: 넘치지 않고, 들리고, 길이가 알맞다', () => {
    const lines: string[] = [];
    let total = 0;
    for (const s of sounds.sort((a, b) => a.name.localeCompare(b.name))) {
      const t0 = performance.now();
      const r = renderRecipe(s.recipe, 1);
      const ms = performance.now() - t0;
      total += ms;
      const m = measure(r.l, r.r, r.sr);
      lines.push(row(s.name, m, ms, r.r !== null));
      for (let i = 0; i < r.l.length; i++) {
        if (!Number.isFinite(r.l[i])) throw new Error(`${s.name}: 셈이 터졌다 (${i})`);
      }
      expect(m.peak, `${s.name} 봉우리`).toBeLessThan(0.98);
      expect(m.peak, `${s.name} 봉우리`).toBeGreaterThan(0.02);
      expect(m.loud, `${s.name} 크기`).toBeGreaterThan(-50);
      expect(m.dur, `${s.name} 길이`).toBeGreaterThan(0.008);
      expect(m.dur, `${s.name} 길이`).toBeLessThan(9);
    }
    if (report) {
      appendFileSync(
        report,
        `${'이름'.padEnd(20)}  peak    loud    dur  centr  ons sub low mid  hi  ch    ms\n${lines.join('\n')}\n합계 ${total.toFixed(0)}ms · ${sounds.length}개\n`,
      );
    }
  });

  it('같은 씨앗이면 같은 소리, 다른 씨앗이면 다른 잡음', () => {
    const s = allSounds().find((x) => x.name === 'hit_soft')!;
    const a = renderRecipe(s.recipe, 3);
    const b = renderRecipe(s.recipe, 3);
    const c = renderRecipe(s.recipe, 4);
    expect(Array.from(a.l.slice(0, 400))).toEqual(Array.from(b.l.slice(0, 400)));
    let diff = 0;
    for (let i = 0; i < Math.min(a.l.length, c.l.length); i++) diff += Math.abs(a.l[i] - c.l[i]);
    expect(diff).toBeGreaterThan(0.01);
  });

  it('악기: 음마다 구워지고 음정이 맞는다', () => {
    const lines: string[] = [];
    for (const name of instrumentNames()) {
      const inst = findInstrument(name)!;
      for (const freq of [146.83, 220, 329.63, 440, 659.26]) {
        for (const orn of ['plain', 'vib', 'break', 'rise', 'fall'] as const) {
          const t0 = performance.now();
          const r = renderRecipe(inst.note({ freq, dur: 0.9, orn }), 1);
          const ms = performance.now() - t0;
          const m = measure(r.l, r.r, r.sr);
          expect(m.peak).toBeLessThan(0.98);
          expect(m.loud).toBeGreaterThan(-40);
          if (orn === 'plain') {
            lines.push(row(`${name} ${Math.round(freq)}Hz`, m, ms, r.r !== null));
            // 음정: 스펙트럼에서 가장 센 자리가 기음 또는 그 배음이어야 한다
            const f = dominant(r.l, r.sr);
            const ratio = f / freq;
            const near = Math.abs(ratio - Math.round(ratio));
            expect(near, `${name} ${freq}Hz → ${f.toFixed(1)}Hz`).toBeLessThan(0.03 * Math.max(1, Math.round(ratio)));
          }
        }
      }
    }
    if (report) appendFileSync(report, `\n악기\n${lines.join('\n')}\n`);
  });
});

/** 가장 센 주파수(Hz). 긴 창으로 잰다 */
function dominant(x: Float32Array, sr: number): number {
  const N = 32768;
  const re = new Float32Array(N);
  const im = new Float32Array(N);
  const start = Math.min(x.length - 1, Math.round(0.18 * sr));
  for (let i = 0; i < N && start + i < x.length; i++) {
    re[i] = x[start + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)));
  }
  let best = 0;
  let bestF = 0;
  fft(re, im);
  for (let i = Math.floor((50 * N) / sr); i < (3000 * N) / sr; i++) {
    const p = re[i] * re[i] + im[i] * im[i];
    if (p > best) {
      best = p;
      bestF = (i * sr) / N;
    }
  }
  return bestF;
}
