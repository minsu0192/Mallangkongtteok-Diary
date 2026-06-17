import Phaser from "phaser";
import { getCatalogItem } from "../malkongCatalog";
import { platformBridge } from "../platformBridge";
import type { Malkong } from "../types";

interface SceneData {
  malkongs: Malkong[];
  onPlacementChange: (id: string, x: number, y: number) => void;
}

interface MalkongActor {
  data: Malkong;
  container: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Image;
  face: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Ellipse;
  anchorX: number;
  anchorY: number;
  targetX: number;
  targetY: number;
  isDragging: boolean;
}

const WORLD_WIDTH = 390;
const WORLD_HEIGHT = 640;
const FLOOR_TOP = 190;
const SPRITE_SIZE = 64;
const SPRITE_SCALE = 1.38;

export class MalkongScene extends Phaser.Scene {
  private actors = new Map<string, MalkongActor>();
  private onPlacementChange: SceneData["onPlacementChange"] = () => undefined;

  constructor() {
    super("malkong-room");
  }

  init(data: SceneData) {
    this.onPlacementChange = data.onPlacementChange;
    this.registry.set("malkongs", data.malkongs);
  }

  create() {
    this.cameras.main.setBackgroundColor("#f8dccd");
    this.createRoom();
    this.createActors(this.registry.get("malkongs") as Malkong[]);
  }

  update(_: number, delta: number) {
    const t = Math.min(delta / 1000, 0.04);

    for (const actor of this.actors.values()) {
      if (!actor.isDragging) {
        actor.container.x += (actor.targetX - actor.container.x) * Math.min(1, t * 10);
        actor.container.y += (actor.targetY - actor.container.y) * Math.min(1, t * 10);
      }

      const pullX = actor.anchorX - actor.container.x;
      const pullY = actor.anchorY - actor.container.y;
      const pull = Math.min(1, Math.hypot(pullX, pullY) / 95);

      actor.body.rotation = Phaser.Math.Clamp(pullX / 280, -0.18, 0.18);
      actor.face.rotation = actor.body.rotation * 0.45;
      actor.body.scaleX = SPRITE_SCALE * (1 + pull * 0.14);
      actor.body.scaleY = SPRITE_SCALE * (1 + pull * 0.2);
      actor.face.scaleX = SPRITE_SCALE * (1 + pull * 0.08);
      actor.face.scaleY = SPRITE_SCALE * (1 + pull * 0.14);
      actor.face.y = -3 + pull * 4;

      if (!actor.isDragging) {
        actor.body.scaleX += (SPRITE_SCALE - actor.body.scaleX) * Math.min(1, t * 14);
        actor.body.scaleY += (SPRITE_SCALE - actor.body.scaleY) * Math.min(1, t * 14);
        actor.face.scaleX += (SPRITE_SCALE - actor.face.scaleX) * Math.min(1, t * 14);
        actor.face.scaleY += (SPRITE_SCALE - actor.face.scaleY) * Math.min(1, t * 14);
        actor.body.rotation += (0 - actor.body.rotation) * Math.min(1, t * 12);
        actor.face.rotation += (0 - actor.face.rotation) * Math.min(1, t * 12);
        actor.face.y += (-3 - actor.face.y) * Math.min(1, t * 10);
      }
    }
  }

  private createRoom() {
    const g = this.add.graphics();

    g.fillStyle(0xffefe3, 1);
    g.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    g.fillStyle(0xf3c8b2, 1);
    g.fillRect(0, FLOOR_TOP, WORLD_WIDTH, WORLD_HEIGHT - FLOOR_TOP);

    g.lineStyle(2, 0xdfaa91, 0.55);
    for (let y = FLOOR_TOP + 38; y < WORLD_HEIGHT; y += 38) {
      g.lineBetween(0, y, WORLD_WIDTH, y);
    }

    g.fillStyle(0xeaa7a4, 1);
    g.fillRoundedRect(25, 48, 118, 92, 10);
    g.fillStyle(0xfff8ed, 1);
    g.fillRoundedRect(35, 58, 98, 72, 7);
    g.fillStyle(0xb7d8c0, 1);
    g.fillRoundedRect(252, 58, 92, 84, 12);
    g.fillStyle(0xf9f0d6, 1);
    g.fillRoundedRect(263, 70, 70, 58, 8);

    g.fillStyle(0xd4957c, 1);
    g.fillRoundedRect(52, 242, 286, 230, 18);
    g.fillStyle(0xffdfbd, 1);
    g.fillRoundedRect(68, 258, 254, 198, 12);

    this.add
      .text(WORLD_WIDTH / 2, 28, "말랑콩떡 다이어리", {
        fontFamily: "sans-serif",
        fontSize: "18px",
        color: "#5d4037",
        fontStyle: "700"
      })
      .setOrigin(0.5, 0);
  }

  private createActors(malkongs: Malkong[]) {
    for (const malkong of malkongs) {
      const actor = this.createActor(malkong);
      this.actors.set(malkong.id, actor);
    }
  }

  private createActor(malkong: Malkong): MalkongActor {
    const textureKey = `malkong-${malkong.species}`;
    const faceKey = `malkong-face-${malkong.species}`;
    this.ensureTextures(malkong, textureKey, faceKey);

    const x = (malkong.x / 100) * WORLD_WIDTH;
    const y = FLOOR_TOP + ((malkong.y / 100) * (WORLD_HEIGHT - FLOOR_TOP));
    const shadow = this.add.ellipse(0, 27, 54, 14, 0x8b6b5b, 0.18);
    const body = this.add.image(0, 0, textureKey).setScale(SPRITE_SCALE).setOrigin(0.5, 0.62);
    const face = this.add.image(0, -3, faceKey).setScale(SPRITE_SCALE).setOrigin(0.5, 0.62);
    const container = this.add.container(x, y, [shadow, body, face]);

    container.setSize(96, 96);
    container.setInteractive({ draggable: true, useHandCursor: true });
    this.input.setDraggable(container);

    const actor: MalkongActor = {
      data: malkong,
      container,
      body,
      face,
      shadow,
      anchorX: x,
      anchorY: y,
      targetX: x,
      targetY: y,
      isDragging: false
    };

    container.on("pointerdown", () => {
      actor.isDragging = true;
      actor.anchorX = container.x;
      actor.anchorY = container.y;
      actor.targetX = container.x;
      actor.targetY = container.y;
      shadow.setScale(0.72);
      shadow.setAlpha(0.12);
      platformBridge.haptic?.("light");
    });

    container.on("drag", (_pointer: Phaser.Input.Pointer, dragX: number, dragY: number) => {
      actor.anchorX = Phaser.Math.Clamp(dragX, 34, WORLD_WIDTH - 34);
      actor.anchorY = Phaser.Math.Clamp(dragY, FLOOR_TOP + 30, WORLD_HEIGHT - 34);
      container.x += (actor.anchorX - container.x) * 0.28;
      container.y += (actor.anchorY - container.y) * 0.28;
    });

    container.on("dragend", () => {
      actor.isDragging = false;
      actor.targetX = actor.anchorX;
      actor.targetY = actor.anchorY;
      shadow.setScale(1);
      shadow.setAlpha(0.18);

      this.tweens.add({
        targets: [body, face],
        scaleX: SPRITE_SCALE * 1.06,
        scaleY: SPRITE_SCALE * 0.92,
        duration: 90,
        yoyo: true,
        ease: "Sine.easeOut"
      });

      this.onPlacementChange(
        malkong.id,
        Math.round((actor.targetX / WORLD_WIDTH) * 100),
        Math.round(((actor.targetY - FLOOR_TOP) / (WORLD_HEIGHT - FLOOR_TOP)) * 100)
      );
    });

    container.on("pointerup", () => {
      if (!actor.isDragging) {
        this.tweens.add({
          targets: container,
          y: container.y - 8,
          duration: 110,
          yoyo: true,
          ease: "Sine.easeOut"
        });
      }
    });

    return actor;
  }

  private ensureTextures(malkong: Malkong, textureKey: string, faceKey: string) {
    if (this.textures.exists(textureKey) && this.textures.exists(faceKey)) {
      return;
    }

    const item = getCatalogItem(malkong.species);
    const canvas = this.textures.createCanvas(textureKey, SPRITE_SIZE, SPRITE_SIZE);
    const faceCanvas = this.textures.createCanvas(faceKey, SPRITE_SIZE, SPRITE_SIZE);

    if (!canvas || !faceCanvas) {
      return;
    }

    const ctx = canvas.getContext();
    const faceCtx = faceCanvas.getContext();
    ctx.imageSmoothingEnabled = false;
    faceCtx.imageSmoothingEnabled = false;

    drawPixelMalkongBase(ctx, item.kind, item.body, item.belly, item.accent, item.outline);
    drawPixelMalkongFace(faceCtx, item.kind, item.accent, item.outline);

    canvas.refresh();
    faceCanvas.refresh();
  }
}

function fill(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function drawPixelMalkongBase(
  ctx: CanvasRenderingContext2D,
  kind: "cat" | "dog" | "rabbit" | "penguin",
  body: string,
  belly: string,
  accent: string,
  outline: string
) {
  ctx.clearRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);

  if (kind === "rabbit") {
    pixelOval(ctx, outline, 17, 1, 10, 31);
    pixelOval(ctx, outline, 37, 1, 10, 31);
    pixelOval(ctx, body, 19, 4, 6, 25);
    pixelOval(ctx, body, 39, 4, 6, 25);
    fill(ctx, accent, 21, 12, 3, 11);
    fill(ctx, accent, 41, 12, 3, 11);
  }

  if (kind === "cat") {
    pixelTriangle(ctx, outline, 14, 19, 23, 7, 27, 22);
    pixelTriangle(ctx, outline, 50, 19, 41, 7, 37, 22);
    pixelTriangle(ctx, body, 17, 18, 23, 11, 25, 22);
    pixelTriangle(ctx, body, 47, 18, 41, 11, 39, 22);
  }

  if (kind === "dog") {
    pixelOval(ctx, outline, 4, 21, 16, 24);
    pixelOval(ctx, outline, 44, 21, 16, 24);
    pixelOval(ctx, accent, 7, 23, 11, 20);
    pixelOval(ctx, accent, 46, 23, 11, 20);
  }

  if (kind === "penguin") {
    pixelOval(ctx, outline, 11, 5, 42, 55);
    pixelOval(ctx, body, 15, 8, 34, 49);
    pixelOval(ctx, belly, 22, 19, 20, 35);
    fill(ctx, accent, 27, 29, 10, 4);
    fill(ctx, accent, 30, 33, 5, 6);
    fill(ctx, accent, 18, 57, 12, 4);
    fill(ctx, accent, 35, 57, 12, 4);
    fill(ctx, "#ffffff", 20, 23, 4, 8);
  } else {
    pixelOval(ctx, outline, 9, 17, 46, 43);
    pixelOval(ctx, body, 13, 20, 38, 36);
    pixelOval(ctx, belly, 22, 39, 20, 18);
  }

  if (kind === "cat" && body !== "#3c3a44") {
    fill(ctx, accent, 16, 24, 6, 4);
    fill(ctx, accent, 42, 24, 6, 4);
  }

  fill(ctx, "#f2a3b1", 13, 37, 8, 5);
  fill(ctx, "#f2a3b1", 43, 37, 8, 5);
}

function drawPixelMalkongFace(
  ctx: CanvasRenderingContext2D,
  kind: "cat" | "dog" | "rabbit" | "penguin",
  accent: string,
  outline: string
) {
  ctx.clearRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  fill(ctx, outline, 21, 31, 4, 5);
  fill(ctx, outline, 40, 31, 4, 5);
  fill(ctx, outline, 30, 37, 4, 2);
  fill(ctx, outline, 34, 39, 4, 2);

  if (kind === "cat") {
    fill(ctx, accent, 30, 36, 5, 4);
    fill(ctx, outline, 16, 33, 8, 2);
    fill(ctx, outline, 40, 33, 8, 2);
  }

  if (kind === "dog") {
    pixelOval(ctx, accent, 25, 35, 14, 12);
    fill(ctx, outline, 30, 38, 5, 3);
  }

  if (kind === "penguin") {
    fill(ctx, accent, 27, 34, 10, 4);
    fill(ctx, accent, 31, 38, 4, 4);
  }
}

function pixelOval(
  ctx: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const rx = w / 2;
  const ry = h / 2;
  const cx = x + rx;
  const cy = y + ry;

  for (let yy = y; yy < y + h; yy += 1) {
    for (let xx = x; xx < x + w; xx += 1) {
      const dx = (xx + 0.5 - cx) / rx;
      const dy = (yy + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) {
        fill(ctx, color, xx, yy, 1, 1);
      }
    }
  }
}

function pixelTriangle(
  ctx: CanvasRenderingContext2D,
  color: string,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number
) {
  const minX = Math.min(x1, x2, x3);
  const maxX = Math.max(x1, x2, x3);
  const minY = Math.min(y1, y2, y3);
  const maxY = Math.max(y1, y2, y3);
  const area = edge(x1, y1, x2, y2, x3, y3);

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const w1 = edge(x2, y2, x3, y3, x, y);
      const w2 = edge(x3, y3, x1, y1, x, y);
      const w3 = edge(x1, y1, x2, y2, x, y);
      if ((w1 >= 0 && w2 >= 0 && w3 >= 0) || (w1 <= 0 && w2 <= 0 && w3 <= 0)) {
        if (area !== 0) fill(ctx, color, x, y, 1, 1);
      }
    }
  }
}

function edge(x1: number, y1: number, x2: number, y2: number, x: number, y: number) {
  return (x - x1) * (y2 - y1) - (y - y1) * (x2 - x1);
}
