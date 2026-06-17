import Phaser from "phaser";
import malkongReferenceUrl from "../../reference/preview.png";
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

type MalkongKind = "cat" | "dog" | "rabbit" | "penguin";

const WORLD_WIDTH = 390;
const WORLD_HEIGHT = 640;
const FLOOR_TOP = 190;
const SPRITE_SIZE = 64;
const SPRITE_SCALE = 1.12;
const REFERENCE_TEXTURE_KEY = "malkong-reference";

const REFERENCE_CROPS: Record<MalkongKind, { x: number; y: number; width: number; height: number }> = {
  rabbit: { x: 96, y: 36, width: 250, height: 372 },
  penguin: { x: 500, y: 72, width: 264, height: 336 },
  cat: { x: 920, y: 48, width: 286, height: 360 },
  dog: { x: 1288, y: 108, width: 316, height: 300 }
};

export class MalkongScene extends Phaser.Scene {
  private actors = new Map<string, MalkongActor>();
  private onPlacementChange: SceneData["onPlacementChange"] = () => undefined;

  constructor() {
    super("malkong-room");
  }

  preload() {
    if (!this.textures.exists(REFERENCE_TEXTURE_KEY)) {
      this.load.image(REFERENCE_TEXTURE_KEY, malkongReferenceUrl);
    }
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
    const shadow = this.add.ellipse(0, 29, 46, 12, 0x8b6b5b, 0.18);
    const body = this.add.image(0, 0, textureKey).setScale(SPRITE_SCALE).setOrigin(0.5, 0.62);
    const face = this.add.image(0, -3, faceKey).setScale(SPRITE_SCALE).setOrigin(0.5, 0.62);
    const container = this.add.container(x, y, [shadow, body, face]);

    container.setSize(78, 86);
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

    drawReferenceMalkong(ctx, this.textures.get(REFERENCE_TEXTURE_KEY).getSourceImage() as HTMLImageElement, item.kind);

    canvas.refresh();
    faceCanvas.refresh();
  }
}

function drawReferenceMalkong(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement,
  kind: MalkongKind
) {
  ctx.clearRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  const crop = REFERENCE_CROPS[kind];
  const padding = kind === "rabbit" ? 3 : 5;
  const scale = Math.min((SPRITE_SIZE - padding * 2) / crop.width, (SPRITE_SIZE - padding * 2) / crop.height);
  const width = Math.round(crop.width * scale);
  const height = Math.round(crop.height * scale);
  const dx = Math.floor((SPRITE_SIZE - width) / 2);
  const dy = Math.floor(SPRITE_SIZE - height - 2);

  ctx.drawImage(source, crop.x, crop.y, crop.width, crop.height, dx, dy, width, height);

  const image = ctx.getImageData(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const isReferenceBackground = r > 238 && g > 235 && b > 228;
    if (isReferenceBackground) {
      data[i + 3] = 0;
    }
  }
  ctx.putImageData(image, 0, 0);
}
