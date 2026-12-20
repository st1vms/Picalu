import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PacingController,
  resolveMultiFrameVisualPacingMs,
  resolveWebGpuBatchLimit,
  resolveWebGpuPacingDelayMs,
  shouldWakePacingForIncomingPriority,
} from '../../src/offscreen/worker/gpu-pacing';
import { getSettings, STORAGE_KEYS } from '../../src/shared/storage';
import { DEFAULT_SETTINGS, type GpuPacingMode } from '../../src/shared/types';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('GPU Background Pacing', () => {
  it('defaults to off and normalizes invalid stored values', async () => {
    expect(DEFAULT_SETTINGS.gpuPacingMode).toBe('off');

    const storageMap: Record<string, unknown> = {
      [STORAGE_KEYS.SETTINGS]: { gpuPacingMode: 'invalid-mode' },
    };
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: vi.fn(async (key: string) => ({ [key]: storageMap[key] })),
        },
      },
    });
    expect((await getSettings()).gpuPacingMode).toBe('off');

    storageMap[STORAGE_KEYS.SETTINGS] = {};
    expect((await getSettings()).gpuPacingMode).toBe('off');

    for (const mode of ['off', 'balanced', 'quiet'] as const satisfies GpuPacingMode[]) {
      storageMap[STORAGE_KEYS.SETTINGS] = { gpuPacingMode: mode };
      expect((await getSettings()).gpuPacingMode).toBe(mode);
    }
  });

  it('computes tier-aware WebGPU micro-batch limits', () => {
    // Active Short / Watch metadata (priority 0) always runs singly
    expect(resolveWebGpuBatchLimit('off', 0, 4)).toBe(1);
    expect(resolveWebGpuBatchLimit('balanced', 0, 4)).toBe(1);
    expect(resolveWebGpuBatchLimit('quiet', 0, 4)).toBe(1);

    // Off never shrinks batch size
    expect(resolveWebGpuBatchLimit('off', 2, 4)).toBe(4);
    expect(resolveWebGpuBatchLimit('off', 5, 4)).toBe(4);
    expect(resolveWebGpuBatchLimit('off', 10, 4)).toBe(4);

    // Balanced keeps visible viewport at full batch, shrinks background
    expect(resolveWebGpuBatchLimit('balanced', 2, 4)).toBe(4);
    expect(resolveWebGpuBatchLimit('balanced', 5, 4)).toBe(2);
    expect(resolveWebGpuBatchLimit('balanced', 10, 4)).toBe(2);

    // Quiet caps visible at 2 and far off-screen at 1
    expect(resolveWebGpuBatchLimit('quiet', 2, 4)).toBe(2);
    expect(resolveWebGpuBatchLimit('quiet', 5, 4)).toBe(2);
    expect(resolveWebGpuBatchLimit('quiet', 10, 4)).toBe(1);
  });

  it('returns 0 ms delay when pacing is off, not on WebGPU, or no WebGPU compute occurred', () => {
    expect(
      resolveWebGpuPacingDelayMs({
        mode: 'quiet',
        nextPriority: 10,
        didWebGpuCompute: false,
        isWebGpuActive: true,
      })
    ).toBe(0);

    expect(
      resolveWebGpuPacingDelayMs({
        mode: 'quiet',
        nextPriority: 10,
        didWebGpuCompute: true,
        isWebGpuActive: false,
      })
    ).toBe(0);

    expect(
      resolveWebGpuPacingDelayMs({
        mode: 'off',
        nextPriority: 10,
        didWebGpuCompute: true,
        isWebGpuActive: true,
      })
    ).toBe(0);
  });

  it('returns expected inter-job cooldowns for off, balanced, and quiet modes across all priority tiers', () => {
    const priorities = [-100, 0, 1, 2, 3, 4, 5, 7, 10, 19];

    expect(
      priorities.map((p) =>
        resolveWebGpuPacingDelayMs({
          mode: 'off',
          nextPriority: p,
          didWebGpuCompute: true,
          isWebGpuActive: true,
        })
      )
    ).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);

    expect(
      priorities.map((p) =>
        resolveWebGpuPacingDelayMs({
          mode: 'balanced',
          nextPriority: p,
          didWebGpuCompute: true,
          isWebGpuActive: true,
        })
      )
    ).toEqual([0, 0, 0, 0, 0, 35, 90, 90, 180, 180]);

    expect(
      priorities.map((p) =>
        resolveWebGpuPacingDelayMs({
          mode: 'quiet',
          nextPriority: p,
          didWebGpuCompute: true,
          isWebGpuActive: true,
        })
      )
    ).toEqual([0, 0, 0, 35, 100, 110, 200, 200, 320, 320]);
  });

  it('computes multi-frame visual pacing only for WebGPU multi-frame background encodes', () => {
    expect(
      resolveMultiFrameVisualPacingMs({
        mode: 'balanced',
        priority: 7,
        frameCount: 1,
        isWebGpuActive: true,
      })
    ).toBe(0);
    expect(
      resolveMultiFrameVisualPacingMs({
        mode: 'balanced',
        priority: 7,
        frameCount: 4,
        isWebGpuActive: false,
      })
    ).toBe(0);
    expect(
      resolveMultiFrameVisualPacingMs({
        mode: 'off',
        priority: 10,
        frameCount: 4,
        isWebGpuActive: true,
      })
    ).toBe(0);
    expect(
      resolveMultiFrameVisualPacingMs({
        mode: 'balanced',
        priority: 4,
        frameCount: 4,
        isWebGpuActive: true,
      })
    ).toBe(0);
    expect(
      resolveMultiFrameVisualPacingMs({
        mode: 'balanced',
        priority: 5,
        frameCount: 4,
        isWebGpuActive: true,
      })
    ).toBe(60);
    expect(
      resolveMultiFrameVisualPacingMs({
        mode: 'quiet',
        priority: 4,
        frameCount: 4,
        isWebGpuActive: true,
      })
    ).toBe(90);
    expect(
      resolveMultiFrameVisualPacingMs({
        mode: 'quiet',
        priority: 2,
        frameCount: 4,
        isWebGpuActive: true,
      })
    ).toBe(0);
  });

  it('wakes immediately for urgent jobs, scroll promotions, and explicit wake calls without leaking timers', async () => {
    vi.useFakeTimers();
    const controller = new PacingController();

    expect(shouldWakePacingForIncomingPriority(-100, 'balanced')).toBe(true);
    expect(shouldWakePacingForIncomingPriority(2, 'quiet')).toBe(true);
    expect(shouldWakePacingForIncomingPriority(5, 'balanced')).toBe(false);

    // 1. Resolves normally after timeout
    let resolved = false;
    const p1 = controller.sleep(180, 10).then(() => {
      resolved = true;
    });
    expect(controller.isSleeping()).toBe(true);
    vi.advanceTimersByTime(179);
    await Promise.resolve();
    expect(resolved).toBe(false);
    vi.advanceTimersByTime(1);
    await p1;
    expect(resolved).toBe(true);
    expect(controller.isSleeping()).toBe(false);

    // 2. Does NOT wake for equal or lower priority
    let p2Done = false;
    const p2 = controller.sleep(200, 5).then(() => {
      p2Done = true;
    });
    controller.wakeIfHigherPriority(5, 'balanced');
    controller.wakeIfHigherPriority(10, 'balanced');
    expect(controller.isSleeping()).toBe(true);
    await Promise.resolve();
    expect(p2Done).toBe(false);

    // 3. Wakes immediately when Sandbox (-100) arrives
    controller.wakeIfHigherPriority(-100, 'balanced');
    await p2;
    expect(p2Done).toBe(true);
    expect(controller.isSleeping()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);

    // 4. Wakes immediately when a visible viewport card (2) arrives during off-screen sleep (10)
    let p3Done = false;
    const p3 = controller.sleep(320, 10).then(() => {
      p3Done = true;
    });
    controller.wakeIfHigherPriority(2, 'quiet');
    await p3;
    expect(p3Done).toBe(true);
    expect(vi.getTimerCount()).toBe(0);

    // 5. Explicit wake() cancels cleanly
    let p4Done = false;
    const p4 = controller.sleep(180, 7).then(() => {
      p4Done = true;
    });
    controller.wake();
    await p4;
    expect(p4Done).toBe(true);
    expect(controller.isSleeping()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);

    // 6. Zero/negative sleep resolves immediately without scheduling a timer
    await controller.sleep(0, 10);
    await controller.sleep(-5, 10);
    expect(controller.isSleeping()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });
});
