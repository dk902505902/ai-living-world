import { PlayerMoveInput } from '../player/PlayerController';

export interface InputActionCallbacks {
  onAction: () => void;
  onInteract: () => void;
  onCycleCamera: () => void;
  onToggleSettings: () => void;
}

/**
 * Unifies touchscreen virtual joystick input and desktop keyboard input
 * into a single zero-allocation directional input vector.
 */
export class InputManager {
  private joyX = 0;
  private joyY = 0;
  private joyMag = 0;

  private keys = new Set<string>();
  private inputBlocked = false;
  private readonly output: PlayerMoveInput = { moveX: 0, moveZ: 0, magnitude: 0 };
  private callbacks: InputActionCallbacks;

  constructor(callbacks: InputActionCallbacks) {
    this.callbacks = callbacks;
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  /**
   * Blocks all movement and combat inputs while typing in chat or editing settings.
   */
  setInputBlocked(blocked: boolean): void {
    this.inputBlocked = blocked;
    if (blocked) {
      this.keys.clear();
      this.joyX = 0;
      this.joyY = 0;
      this.joyMag = 0;
    }
  }

  /**
   * Called by the React VirtualJoystick component on pointer drag/release.
   * x: -1..1 (west..east), y: -1..1 (north..south)
   */
  setJoystickVector(x: number, y: number, magnitude: number): void {
    if (this.inputBlocked) {
      this.joyX = 0;
      this.joyY = 0;
      this.joyMag = 0;
      return;
    }
    this.joyX = x;
    this.joyY = y;
    this.joyMag = magnitude;
  }

  getMoveInput(): PlayerMoveInput {
    if (this.inputBlocked || this.isEditingText()) {
      this.output.moveX = 0;
      this.output.moveZ = 0;
      this.output.magnitude = 0;
      return this.output;
    }

    // Touchscreen joystick takes priority when active
    if (this.joyMag > 0.01) {
      this.output.moveX = this.joyX;
      this.output.moveZ = this.joyY;
      this.output.magnitude = this.joyMag;
      return this.output;
    }

    // Desktop keyboard fallback (WASD / Arrow keys)
    let kx = 0;
    let kz = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) kz -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) kz += 1;

    if (kx !== 0 || kz !== 0) {
      const invLen = 1 / Math.hypot(kx, kz);
      const isWalk = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      this.output.moveX = kx * invLen;
      this.output.moveZ = kz * invLen;
      this.output.magnitude = isWalk ? 0.55 : 1.0;
    } else {
      this.output.moveX = 0;
      this.output.moveZ = 0;
      this.output.magnitude = 0;
    }

    return this.output;
  }

  private isEditingText(): boolean {
    const active = document.activeElement as HTMLElement | null;
    if (!active) return false;
    const tag = active.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || active.isContentEditable;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;

    const target = e.target as HTMLElement | null;
    const tag = target?.tagName;
    if (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      target?.isContentEditable ||
      this.isEditingText()
    ) {
      return;
    }

    if (e.code === 'Escape') {
      this.callbacks.onToggleSettings();
      return;
    }

    if (this.inputBlocked) return;

    this.keys.add(e.code);

    if (e.code === 'Space' || e.code === 'KeyJ') {
      e.preventDefault();
      this.callbacks.onAction();
    } else if (e.code === 'KeyE' || e.code === 'KeyF') {
      e.preventDefault();
      this.callbacks.onInteract();
    } else if (e.code === 'KeyC') {
      this.callbacks.onCycleCamera();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.joyX = 0;
    this.joyY = 0;
    this.joyMag = 0;
  };

  dispose(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }
}
