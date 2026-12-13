import { WorldRegionId } from '../../core/GameStateTypes';

export interface RegionTransitionRequest {
  targetRegion: WorldRegionId;
  spawnX: number;
  spawnZ: number;
  spawnYaw: number;
  label: string;
}

/**
 * Coordinates smooth asynchronous region transitions (Dungeon <-> Whispering Forest)
 * with brief fade pacing and re-entry cooldown so the player never double-triggers a doorway.
 */
export class WorldTransitionManager {
  private transitioning = false;
  private cooldownTimer = 0;

  get isTransitioning(): boolean {
    return this.transitioning;
  }

  get canTrigger(): boolean {
    return !this.transitioning && this.cooldownTimer <= 0;
  }

  update(dt: number): void {
    if (this.cooldownTimer > 0) {
      this.cooldownTimer = Math.max(0, this.cooldownTimer - dt);
    }
  }

  async execute(
    request: RegionTransitionRequest,
    hooks: {
      onFadeStart: (label: string) => void;
      onPerformSwap: (req: RegionTransitionRequest) => Promise<void>;
      onFadeEnd: () => void;
    }
  ): Promise<void> {
    if (this.transitioning) return;
    this.transitioning = true;

    try {
      hooks.onFadeStart(request.label);
      // Short fade-to-dark delay so transition feels natural and smooth
      await new Promise<void>((resolve) => globalThis.setTimeout(resolve, 220));
      await hooks.onPerformSwap(request);
      await new Promise<void>((resolve) => globalThis.setTimeout(resolve, 160));
      this.cooldownTimer = 1.1;
    } finally {
      this.transitioning = false;
      hooks.onFadeEnd();
    }
  }
}
