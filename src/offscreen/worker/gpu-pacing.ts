import type { GpuPacingMode } from '../../shared/types';

/**
 * Resolves the micro-batch cap for WebGPU Pass 1 (`EVALUATE_VIDEO_JOB`) evaluations
 * so background/off-screen bursts stay short and avoid abrupt GPU fan ramp-ups while
 * active/visible cards remain responsive.
 */
export function resolveWebGpuBatchLimit(
  mode: GpuPacingMode,
  priority: number,
  defaultMaxBatch: number
): number {
  const safeMax = Math.max(1, Math.floor(defaultMaxBatch));
  if (priority <= 0) return 1;
  if (mode === 'off') return safeMax;
  if (mode === 'balanced') {
    if (priority <= 2) return safeMax;
    return Math.min(2, safeMax);
  }
  // quiet
  if (priority >= 10) return 1;
  return Math.min(2, safeMax);
}

/**
 * Computes the interruptible inter-job cooldown (ms) after a WebGPU compute job
 * before starting the next queued job at `nextPriority`.
 *
 * Returns 0 whenever pacing is off, the engine is not on WebGPU, the preceding job
 * did not run WebGPU compute (e.g., cache hit / Stage 0 match), or the upcoming job
 * is urgent (Sandbox, active Short / Watch, or live caption/frame).
 */
export function resolveWebGpuPacingDelayMs(opts: {
  mode: GpuPacingMode;
  nextPriority: number;
  didWebGpuCompute: boolean;
  isWebGpuActive: boolean;
}): number {
  if (
    opts.mode === 'off' ||
    !opts.didWebGpuCompute ||
    !opts.isWebGpuActive ||
    opts.nextPriority <= 1
  ) {
    return 0;
  }

  if (opts.mode === 'balanced') {
    if (opts.nextPriority <= 3) return 0;
    if (opts.nextPriority === 4) return 35;
    if (opts.nextPriority <= 7) return 90;
    return 180;
  }

  // quiet
  if (opts.nextPriority === 2) return 35;
  if (opts.nextPriority === 3) return 100;
  if (opts.nextPriority === 4) return 110;
  if (opts.nextPriority <= 7) return 200;
  return 320;
}

/**
 * Computes the interruptible inter-frame cooldown (ms) when encoding multiple
 * thumbnail keyframes for a background card on WebGPU.
 */
export function resolveMultiFrameVisualPacingMs(opts: {
  mode: GpuPacingMode;
  priority: number;
  frameCount: number;
  isWebGpuActive: boolean;
}): number {
  if (opts.mode === 'off' || !opts.isWebGpuActive || opts.frameCount <= 1) {
    return 0;
  }
  if (opts.mode === 'balanced') {
    return opts.priority >= 5 ? 60 : 0;
  }
  // quiet
  return opts.priority >= 4 ? 90 : 0;
}

/**
 * Returns true when an incoming job priority should immediately cancel any active
 * background pacing sleep (Live Rule Sandbox, active Short/Watch, live caption/frame,
 * or newly scrolled-in visible viewport Pass 1 cards).
 */
export function shouldWakePacingForIncomingPriority(
  incomingPriority: number,
  _mode: GpuPacingMode
): boolean {
  return incomingPriority <= 2;
}

/**
 * Single-slot interruptible sleep controller for the inference worker queue.
 * Ensures timers never leak and any urgent job, scroll promotion, rule update,
 * cancellation, or pacing-mode change cancels the cooldown immediately.
 */
export class PacingController {
  private timerId: ReturnType<typeof setTimeout> | null = null;
  private pendingResolve: (() => void) | null = null;
  private targetPriority: number | null = null;

  public sleep(ms: number, nextPriority?: number): Promise<void> {
    if (!Number.isFinite(ms) || ms <= 0) {
      return Promise.resolve();
    }
    if (this.timerId !== null || this.pendingResolve !== null) {
      this.wake();
    }
    this.targetPriority = nextPriority ?? null;
    return new Promise<void>((resolve) => {
      this.pendingResolve = resolve;
      this.timerId = setTimeout(() => {
        this.timerId = null;
        this.targetPriority = null;
        const done = this.pendingResolve;
        this.pendingResolve = null;
        done?.();
      }, ms);
    });
  }

  public wake(): void {
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
    this.targetPriority = null;
    const done = this.pendingResolve;
    this.pendingResolve = null;
    done?.();
  }

  public wakeIfHigherPriority(incomingPriority: number, mode: GpuPacingMode = 'off'): void {
    if (!this.isSleeping()) return;
    if (
      shouldWakePacingForIncomingPriority(incomingPriority, mode) ||
      (this.targetPriority !== null && incomingPriority < this.targetPriority)
    ) {
      this.wake();
    }
  }

  public isSleeping(): boolean {
    return this.timerId !== null;
  }
}
