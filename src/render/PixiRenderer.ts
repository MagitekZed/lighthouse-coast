import { Application, Container } from 'pixi.js';
import type { GameState } from '../game/GameState';
import { gridWorldWidth, gridWorldHeight } from '../game/grid';
import { fitTransform, type Transform } from './transform';
import { GridLayer } from './layers/GridLayer';
import { TerrainLayer } from './layers/TerrainLayer';
import { ShipLayer } from './layers/ShipLayer';
import { LightLayer } from './layers/LightLayer';
import { ShadowLayer } from './layers/ShadowLayer';
import { UiLayer } from './layers/UiLayer';

/** Dark sea background. */
const SEA_COLOR = 0x070b10;

/**
 * Owns the Pixi Application, stage, and the six layer containers. Its ONLY job
 * is to draw a Readonly<GameState> — it does NOT run the simulation (the
 * fixed-timestep loop in game/loop.ts owns that) and it NEVER mutates state.
 *
 * Layer draw order (back -> front): Terrain, Grid, Light, Shadow, Ship, Ui.
 * The Light layer composites additively (see LightLayer); the Shadow layer draws
 * sea-dark occlusion polygons ON TOP of it to carve hard shadow edges (cosmetic,
 * consistent with the lit-test's line-of-sight clause).
 */
export class PixiRenderer {
  readonly app = new Application();

  private readonly gridLayer = new GridLayer();
  private readonly terrainLayer = new TerrainLayer();
  private readonly shipLayer = new ShipLayer();
  private readonly lightLayer = new LightLayer();
  private readonly shadowLayer = new ShadowLayer();
  private readonly uiLayer = new UiLayer();

  private transform: Transform = { scale: 1, offsetX: 0, offsetY: 0 };
  private worldW = 0;
  private worldH = 0;

  /**
   * Boot a full-window Pixi Application mounted into `mount`. Async because
   * Pixi v8's renderer init is async. Call once before the first draw.
   */
  async init(mount: HTMLElement, state: Readonly<GameState>): Promise<void> {
    this.worldW = gridWorldWidth(state.grid);
    this.worldH = gridWorldHeight(state.grid);

    await this.app.init({
      background: SEA_COLOR,
      resizeTo: window,
      antialias: true,
      autoDensity: true,
      resolution: window.devicePixelRatio || 1,
    });
    mount.appendChild(this.app.canvas);

    // Back-to-front composition order.
    const stage = this.app.stage as Container;
    stage.addChild(this.terrainLayer.container);
    stage.addChild(this.gridLayer.container);
    stage.addChild(this.lightLayer.container);
    stage.addChild(this.shadowLayer.container);
    stage.addChild(this.shipLayer.container);
    stage.addChild(this.uiLayer.container);

    this.recomputeTransform();
    this.app.renderer.on('resize', () => this.recomputeTransform());
  }

  private recomputeTransform(): void {
    const { width, height } = this.app.renderer;
    // renderer.width/height are in physical pixels; divide by resolution for CSS px.
    const res = this.app.renderer.resolution;
    this.transform = fitTransform(
      this.worldW,
      this.worldH,
      width / res,
      height / res,
    );
  }

  /**
   * Draw the latest state. Read-only; never mutates `state`. `alpha` in [0,1) is
   * the fractional progress toward the next fixed sim step; layers lerp each
   * entity's prev->current state by it for smoothness between fixed steps.
   */
  draw(state: Readonly<GameState>, alpha: number): void {
    const t = this.transform;
    this.terrainLayer.draw(state, t);
    this.gridLayer.draw(state, t);
    this.lightLayer.draw(state, t, alpha);
    this.shadowLayer.draw(state, t, alpha);
    this.shipLayer.draw(state, t, alpha);
    this.uiLayer.draw(state, t, alpha);
  }

  destroy(): void {
    this.app.destroy(true, { children: true });
  }
}
