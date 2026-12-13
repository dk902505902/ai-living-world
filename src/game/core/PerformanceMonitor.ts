import * as THREE from 'three';

export interface PerformanceMetrics {
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  memoryMB: number | null;
}

/**
 * Monitors rolling FPS, draw calls, triangle counts, and JS heap memory (when supported).
 * Triggers automatic graphics quality fallback if sustained FPS drops below threshold on GPU devices.
 */
export class PerformanceMonitor {
  private frames = 0;
  private accumTime = 0;
  private lowFpsStreakSec = 0;
  private currentFps = 60;
  private currentFrameMs = 16.6;

  update(
    dt: number,
    renderer: THREE.WebGLRenderer,
    autoFallbackEnabled: boolean,
    isSoftwareGl: boolean,
    onRequestDowngrade: () => void
  ): PerformanceMetrics | null {
    this.frames++;
    this.accumTime += dt;

    if (this.accumTime < 0.75) {
      return null;
    }

    this.currentFps = Math.round(this.frames / this.accumTime);
    this.currentFrameMs = Math.round((this.accumTime / Math.max(1, this.frames)) * 1000 * 10) / 10;

    // Automatic fallback monitor (ignored on software WebGL to avoid spurious downgrade notices)
    if (autoFallbackEnabled && !isSoftwareGl) {
      if (this.currentFps < 23) {
        this.lowFpsStreakSec += this.accumTime;
        if (this.lowFpsStreakSec >= 4.0) {
          this.lowFpsStreakSec = 0;
          onRequestDowngrade();
        }
      } else {
        this.lowFpsStreakSec = Math.max(0, this.lowFpsStreakSec - this.accumTime * 0.5);
      }
    }

    this.frames = 0;
    this.accumTime = 0;

    const perfWithMem = performance as Performance & {
      memory?: { usedJSHeapSize: number };
    };
    const memoryMB = perfWithMem.memory
      ? Math.round(perfWithMem.memory.usedJSHeapSize / (1024 * 1024))
      : null;

    return {
      fps: this.currentFps,
      frameTimeMs: this.currentFrameMs,
      drawCalls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      memoryMB,
    };
  }
}
