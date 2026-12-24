// A picture drawn once on a 2D canvas, then read by the shaders as a texture.
import { CanvasSource, type TextureSource } from 'pixi.js';
import type { Page } from './print';

export class Layer {
  private readonly canvas = document.createElement('canvas');
  private texture = new CanvasSource({ resource: this.canvas });
  /** Hands each new texture to the shader that reads it. */
  use: (texture: TextureSource) => void = () => {};

  /** `lost` runs when the browser has thrown the drawing away and it must be done again. */
  constructor(private readonly lost: () => void) {
    this.canvas.addEventListener('contextrestored', lost);
  }

  get source(): TextureSource { return this.texture; }

  draw(page: Page, paint: (canvas: HTMLCanvasElement) => void): void {
    this.canvas.width = Math.round(page.width * page.dpr);
    this.canvas.height = Math.round(page.height * page.dpr);
    paint(this.canvas);
    const old = this.texture;
    this.texture = new CanvasSource({ resource: this.canvas, scaleMode: 'linear', autoGarbageCollect: false });
    this.use(this.texture);
    old.destroy();
  }

  destroy(): void {
    this.canvas.removeEventListener('contextrestored', this.lost);
    this.texture.destroy();
    this.canvas.width = this.canvas.height = 0;
  }
}
