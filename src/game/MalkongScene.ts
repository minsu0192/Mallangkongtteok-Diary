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
      actor.body.scaleX = 1 + pull * 0.14;
      actor.body.scaleY = 1 + pull * 0.22;
      actor.face.y = -2 + pull * 4;

      if (!actor.isDragging) {
        actor.body.scaleX += (1 - actor.body.scaleX) * Math.min(1, t * 14);
        actor.body.scaleY += (1 - actor.body.scaleY) * Math.min(1, t * 14);
        actor.body.rotation += (0 - actor.body.rotation) * Math.min(1, t * 12);
        actor.face.rotation += (0 - actor.face.rotation) * Math.min(1, t * 12);
        actor.face.y += (-2 - actor.face.y) * Math.min(1, t * 10);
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
    const shadow = this.add.ellipse(0, 17, 38, 11, 0x8b6b5b, 0.18);
    const body = this.add.image(0, 0, textureKey).setScale(2.45).setOrigin(0.5, 0.62);
    const face = this.add.image(0, -2, faceKey).setScale(2.45).setOrigin(0.5, 0.62);
    const container = this.add.container(x, y, [shadow, body, face]);

    container.setSize(76, 76);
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
        scaleX: 2.55,
        scaleY: 2.28,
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
    const canvas = this.textures.createCanvas(textureKey, 32, 32);
    const faceCanvas = this.textures.createCanvas(faceKey, 32, 32);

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
  ctx.clearRect(0, 0, 32, 32);

  if (kind === "rabbit") {
    fill(ctx, outline, 9, 1, 5, 10);
    fill(ctx, outline, 18, 1, 5, 10);
    fill(ctx, body, 10, 2, 3, 9);
    fill(ctx, body, 19, 2, 3, 9);
    fill(ctx, accent, 11, 3, 1, 6);
    fill(ctx, accent, 20, 3, 1, 6);
  }

  if (kind === "cat") {
    fill(ctx, outline, 7, 6, 6, 6);
    fill(ctx, outline, 19, 6, 6, 6);
    fill(ctx, body, 9, 8, 4, 4);
    fill(ctx, body, 19, 8, 4, 4);
  }

  if (kind === "dog") {
    fill(ctx, outline, 4, 10, 7, 8);
    fill(ctx, outline, 21, 10, 7, 8);
    fill(ctx, accent, 5, 11, 5, 7);
    fill(ctx, accent, 22, 11, 5, 7);
  }

  fill(ctx, outline, 8, 8, 16, 3);
  fill(ctx, outline, 5, 11, 22, 12);
  fill(ctx, outline, 8, 23, 16, 5);
  fill(ctx, body, 9, 9, 14, 3);
  fill(ctx, body, 7, 12, 18, 11);
  fill(ctx, body, 10, 23, 12, 3);
  fill(ctx, belly, 11, 18, 10, 7);

  if (kind === "penguin") {
    fill(ctx, belly, 10, 10, 12, 13);
    fill(ctx, accent, 14, 15, 4, 3);
    fill(ctx, accent, 9, 27, 5, 2);
    fill(ctx, accent, 18, 27, 5, 2);
  }

  fill(ctx, "#f5a3ad", 8, 18, 3, 2);
  fill(ctx, "#f5a3ad", 21, 18, 3, 2);
}

function drawPixelMalkongFace(
  ctx: CanvasRenderingContext2D,
  kind: "cat" | "dog" | "rabbit" | "penguin",
  accent: string,
  outline: string
) {
  ctx.clearRect(0, 0, 32, 32);
  fill(ctx, outline, 11, 15, 2, 2);
  fill(ctx, outline, 20, 15, 2, 2);
  fill(ctx, outline, 15, 18, 2, 1);
  fill(ctx, outline, 17, 19, 2, 1);

  if (kind === "cat") {
    fill(ctx, accent, 15, 17, 2, 2);
    fill(ctx, outline, 6, 16, 4, 1);
    fill(ctx, outline, 22, 16, 4, 1);
  }

  if (kind === "dog") {
    fill(ctx, accent, 13, 17, 6, 4);
  }

  if (kind === "penguin") {
    fill(ctx, accent, 14, 17, 5, 3);
  }
}
