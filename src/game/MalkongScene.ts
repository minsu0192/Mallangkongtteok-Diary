import Phaser from "phaser";
import { getBreedProfile, getDecorItem } from "../gameCatalog";
import { platformBridge } from "../platformBridge";
import type {
  EmotionTag,
  HouseAreaId,
  Malkong,
  MalkongBreedId,
  MalkongExpression,
  MalkongMotion,
  MalkongPersonality,
  PlacedDecor
} from "../types";

interface SceneData {
  malkongs: Malkong[];
  placedDecor: PlacedDecor[];
  currentArea: HouseAreaId;
  unlockedAreas: HouseAreaId[];
  emotion?: EmotionTag;
  mode: "care" | "decorate" | "collection";
  onPlacementChange: (id: string, x: number, y: number) => void;
  onDecorPlacementChange: (id: string, x: number, y: number) => void;
  onMalkongInteract: (id: string) => void;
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
  homeX: number;
  homeY: number;
  motion: MalkongMotion;
  expression: MalkongExpression;
  stateStartedAt: number;
  stateUntil: number;
  nextMoveAt: number;
  nextActionAt: number;
  nextChatterAt: number;
  isDragging: boolean;
  didDrag: boolean;
  bubble: Phaser.GameObjects.Container;
  bubbleBg: Phaser.GameObjects.Graphics;
  bubbleText: Phaser.GameObjects.Text;
  bubbleUntil: number;
}

interface DecorActor {
  data: PlacedDecor;
  container: Phaser.GameObjects.Container;
  label: Phaser.GameObjects.Text;
  anchorX: number;
  anchorY: number;
}

const WORLD_WIDTH = 520;
const WORLD_HEIGHT = 720;
const FLOOR_TOP = 218;
const SPRITE_SIZE = 128;
const SPRITE_SCALE = 0.59;
const COZY_FONT =
  '"Cafe24Ssurround", "Jua", "Apple SD Gothic Neo", "NanumSquareRound", "Malgun Gothic", sans-serif';
const TEXT_RESOLUTION = Math.min(3, Math.max(2, Math.round(window.devicePixelRatio || 2)));

const EXPRESSION_ORDER: MalkongExpression[] = [
  "neutral",
  "happy",
  "delighted",
  "sleepy",
  "surprised",
  "expecting",
  "grumpy",
  "relaxed",
  "full",
  "flustered"
];

export class MalkongScene extends Phaser.Scene {
  private actors = new Map<string, MalkongActor>();
  private decorActors = new Map<string, DecorActor>();
  private backgroundObjects: Phaser.GameObjects.GameObject[] = [];
  private currentArea: HouseAreaId = "living-room";
  private unlockedAreas: HouseAreaId[] = ["living-room", "yard"];
  private emotion?: EmotionTag;
  private mode: SceneData["mode"] = "care";
  private onPlacementChange: SceneData["onPlacementChange"] = () => undefined;
  private onDecorPlacementChange: SceneData["onDecorPlacementChange"] = () => undefined;
  private onMalkongInteract: SceneData["onMalkongInteract"] = () => undefined;

  constructor() {
    super("malkong-room");
  }

  preload() {}

  init(data: SceneData) {
    this.syncCallbacks(data);
    this.registry.set("malkongs", data.malkongs);
    this.registry.set("placedDecor", data.placedDecor);
    this.registry.set("currentArea", data.currentArea);
    this.registry.set("unlockedAreas", data.unlockedAreas);
    this.registry.set("emotion", data.emotion);
  }

  create() {
    this.cameras.main.setBackgroundColor("#fff1df");
    this.currentArea = this.registry.get("currentArea") as HouseAreaId;
    this.unlockedAreas = this.registry.get("unlockedAreas") as HouseAreaId[];
    this.emotion = this.registry.get("emotion") as EmotionTag | undefined;
    this.createAreaBackground(this.currentArea);
    this.createDecor(this.registry.get("placedDecor") as PlacedDecor[]);
    this.createActors(this.registry.get("malkongs") as Malkong[]);
    this.game.events.on("sync-room", this.syncData, this);
    this.game.events.on("show-treat", this.onShowTreat, this);
  }

  update(time: number, delta: number) {
    const t = Math.min(delta / 1000, 0.04);

    for (const actor of this.actors.values()) {
      this.updateActorState(actor, time);

      if (!actor.isDragging && !["sit", "lieDown", "inspect"].includes(actor.motion)) {
        actor.container.x += (actor.targetX - actor.container.x) * Math.min(1, t * 5.2);
        actor.container.y += (actor.targetY - actor.container.y) * Math.min(1, t * 5.2);
        actor.anchorX = actor.container.x;
        actor.anchorY = actor.container.y;
      }

      this.applyMotion(actor, time);
      actor.container.setDepth(actor.container.y + 30);

      if (actor.bubble.visible && time > actor.bubbleUntil) {
        actor.bubbleUntil = Number.MAX_SAFE_INTEGER;
        this.tweens.add({
          targets: actor.bubble,
          alpha: 0,
          duration: 220,
          onComplete: () => actor.bubble.setVisible(false)
        });
      }
    }
  }

  destroy() {
    this.game.events.off("sync-room", this.syncData, this);
    this.game.events.off("show-treat", this.onShowTreat, this);
  }

  private syncCallbacks(data: SceneData) {
    this.currentArea = data.currentArea;
    this.unlockedAreas = data.unlockedAreas;
    this.emotion = data.emotion;
    this.mode = data.mode;
    this.onPlacementChange = data.onPlacementChange;
    this.onDecorPlacementChange = data.onDecorPlacementChange;
    this.onMalkongInteract = data.onMalkongInteract;
  }

  private syncData(data: SceneData) {
    const areaChanged = this.currentArea !== data.currentArea;
    const emotionChanged = this.emotion !== data.emotion;
    this.syncCallbacks(data);

    if (areaChanged || emotionChanged) {
      this.createAreaBackground(data.currentArea);
    }

    if (areaChanged) {
      for (const actor of this.actors.values()) {
        actor.container.destroy(true);
      }
      for (const actor of this.decorActors.values()) {
        actor.container.destroy(true);
      }
      this.actors.clear();
      this.decorActors.clear();
    }

    const nextMalkongIds = new Set(data.malkongs.map((malkong) => malkong.id));
    for (const [id, actor] of this.actors) {
      if (!nextMalkongIds.has(id)) {
        actor.container.destroy(true);
        this.actors.delete(id);
      }
    }

    for (const malkong of data.malkongs) {
      const actor = this.actors.get(malkong.id);
      if (actor) {
        actor.data = malkong;
        if (malkong.currentMotion && malkong.currentMotion !== actor.motion) {
          this.setActorState(actor, malkong.currentMotion, malkong.currentExpression ?? actor.expression, this.time.now, 2400);
        } else if (malkong.currentExpression && malkong.currentExpression !== actor.expression) {
          this.setActorState(actor, actor.motion, malkong.currentExpression, this.time.now, 1800);
        }
      } else {
        this.actors.set(malkong.id, this.createActor(malkong));
      }
    }

    const nextDecorIds = new Set(data.placedDecor.map((decor) => decor.instanceId));
    for (const [id, actor] of this.decorActors) {
      if (!nextDecorIds.has(id)) {
        actor.container.destroy(true);
        this.decorActors.delete(id);
      }
    }

    for (const decor of data.placedDecor) {
      const actor = this.decorActors.get(decor.instanceId);
      if (actor) {
        actor.data = decor;
      } else {
        this.decorActors.set(decor.instanceId, this.createDecorActor(decor));
      }
    }
  }

  private updateActorState(actor: MalkongActor, time: number) {
    if (actor.isDragging) {
      const holdMotion: MalkongMotion = actor.data.affection >= 24 ? "happyHold" : "wiggle";
      this.setActorState(actor, holdMotion, actor.data.affection >= 24 ? "delighted" : "flustered", time, 600);
      return;
    }

    if (time < actor.stateUntil) {
      return;
    }

    const distance = Phaser.Math.Distance.Between(actor.container.x, actor.container.y, actor.targetX, actor.targetY);
    if (distance > 14) {
      const nextMotion: MalkongMotion = distance > 95 ? "hop" : "walk";
      this.setActorState(actor, nextMotion, actor.expression, time, 420);
      return;
    }

    if (time > actor.nextActionAt) {
      const interacted = this.tryStartDecorInteraction(actor, time);
      if (interacted) {
        return;
      }
    }

    if (time > actor.nextMoveAt) {
      this.chooseNextMove(actor, time);
      return;
    }

    if (time > actor.nextChatterAt) {
      this.showSpeech(actor, this.pickChatter(actor), time, 2400);
      actor.nextChatterAt = time + Phaser.Math.Between(13000, 26000);
      this.setActorState(actor, "idle", actor.data.affection > 28 ? "happy" : "relaxed", time, 1400);
      return;
    }

    this.setActorState(actor, "idle", actor.data.affection > 28 ? "happy" : "neutral", time, 900);
  }

  private tryStartDecorInteraction(actor: MalkongActor, time: number) {
    if (this.decorActors.size === 0) {
      actor.nextActionAt = time + Phaser.Math.Between(8000, 15000);
      return false;
    }

    const nearby = [...this.decorActors.values()]
      .map((decor) => ({
        decor,
        distance: Phaser.Math.Distance.Between(actor.container.x, actor.container.y, decor.container.x, decor.container.y)
      }))
      .filter((item) => item.distance < 76)
      .sort((a, b) => a.distance - b.distance)[0]?.decor;

    if (!nearby) {
      actor.nextActionAt = time + Phaser.Math.Between(7000, 14000);
      return false;
    }

    const item = getDecorItem(nearby.data.itemId);
    const interaction =
      actor.data.favoriteDecor === nearby.data.itemId
        ? item.interactions[0]
        : Phaser.Math.RND.pick(item.interactions);

    actor.container.x = nearby.container.x + this.getInteractionOffset(nearby.data.itemId).x;
    actor.container.y = nearby.container.y + this.getInteractionOffset(nearby.data.itemId).y;
    actor.targetX = actor.container.x;
    actor.targetY = actor.container.y;
    this.setActorState(
      actor,
      interaction.motion,
      interaction.expression,
      time,
      Phaser.Math.Between(interaction.durationMs[0], interaction.durationMs[1])
    );
    actor.nextActionAt = time + Phaser.Math.Between(16000, 28000);
    return true;
  }

  private chooseNextMove(actor: MalkongActor, time: number) {
    const decor = this.pickPreferredDecor(actor);
    const shouldVisitDecor = decor && Math.random() < this.getDecorVisitChance(actor);

    if (shouldVisitDecor) {
      const offset = this.getInteractionOffset(decor.data.itemId);
      actor.targetX = Phaser.Math.Clamp(decor.container.x + offset.x + Phaser.Math.Between(-20, 20), 46, WORLD_WIDTH - 46);
      actor.targetY = Phaser.Math.Clamp(decor.container.y + offset.y + Phaser.Math.Between(-8, 18), FLOOR_TOP + 38, WORLD_HEIGHT - 40);
    } else {
      actor.targetX = Phaser.Math.Between(54, WORLD_WIDTH - 54);
      actor.targetY = Phaser.Math.Between(FLOOR_TOP + 86, WORLD_HEIGHT - 52);
    }

    const expression: MalkongExpression = actor.data.personality === "curious" ? "expecting" : "neutral";
    this.setActorState(actor, Math.random() < 0.52 ? "hop" : "walk", expression, time, 700);
    actor.nextMoveAt = time + Phaser.Math.Between(7000, 14000);
  }

  private pickPreferredDecor(actor: MalkongActor) {
    const areaPreferred = [...this.decorActors.values()].find((decor) => {
      if (this.currentArea === "kitchen") {
        return decor.data.itemId === "low-table";
      }
      if (this.currentArea === "bedroom") {
        return decor.data.itemId === "round-rug" || decor.data.itemId === "bean-cushion";
      }
      if (this.currentArea === "yard") {
        return decor.data.itemId === "leaf-plant" || decor.data.itemId === "round-rug";
      }
      return false;
    });

    if (areaPreferred && Math.random() < 0.58) {
      return areaPreferred;
    }

    const preferred = [...this.decorActors.values()].find((decor) => decor.data.itemId === actor.data.favoriteDecor);
    if (preferred && Math.random() < 0.72) {
      return preferred;
    }
    return Phaser.Math.RND.pick([...this.decorActors.values()]);
  }

  private getDecorVisitChance(actor: MalkongActor) {
    if (actor.data.personality === "sleepy") {
      return 0.74;
    }
    if (actor.data.personality === "curious") {
      return 0.7;
    }
    return 0.56;
  }

  private getInteractionOffset(itemId: PlacedDecor["itemId"]) {
    if (itemId === "low-table") {
      return { x: -42, y: 40 };
    }
    if (itemId === "round-rug") {
      return { x: 0, y: 4 };
    }
    if (itemId === "bean-cushion") {
      return { x: 0, y: 8 };
    }
    return { x: -26, y: 42 };
  }

  private setActorState(
    actor: MalkongActor,
    motion: MalkongMotion,
    expression: MalkongExpression,
    time: number,
    duration: number
  ) {
    if (actor.motion !== motion) {
      actor.stateStartedAt = time;
    }
    actor.motion = motion;
    actor.expression = expression;
    actor.stateUntil = Math.max(actor.stateUntil, time + duration);
    this.setExpression(actor, expression);
  }

  private applyMotion(actor: MalkongActor, time: number) {
    const elapsed = Math.max(0, time - actor.stateStartedAt);
    const wave = Math.sin(elapsed / 120);
    const bounce = Math.abs(Math.sin(elapsed / 150));
    const pullX = actor.anchorX - actor.container.x;
    const pullY = actor.anchorY - actor.container.y;
    const pull = Math.min(1, Math.hypot(pullX, pullY) / 95);

    actor.body.rotation = 0;
    actor.face.rotation = 0;
    actor.body.setScale(SPRITE_SCALE);
    actor.face.setScale(SPRITE_SCALE);
    actor.body.y = 0;
    actor.face.y = -3;
    actor.shadow.setScale(1);
    actor.shadow.setAlpha(0.18);

    if (actor.motion === "walk") {
      actor.body.rotation = wave * 0.055;
      actor.face.rotation = wave * 0.03;
      actor.body.y = -bounce * 3;
      actor.face.y = -3 - bounce * 3;
      actor.shadow.setScale(1 - bounce * 0.08, 1 - bounce * 0.18);
    } else if (actor.motion === "hop") {
      const hop = Math.abs(Math.sin(elapsed / 170));
      actor.body.scaleX = SPRITE_SCALE * (1 + hop * 0.08);
      actor.body.scaleY = SPRITE_SCALE * (1 - hop * 0.05);
      actor.body.y = -hop * 12;
      actor.face.y = -3 - hop * 12;
      actor.shadow.setScale(1 - hop * 0.22, 1 - hop * 0.3);
    } else if (actor.motion === "sit") {
      actor.body.scaleX = SPRITE_SCALE * 1.08;
      actor.body.scaleY = SPRITE_SCALE * 0.9;
      actor.body.y = 8;
      actor.face.y = 3;
      actor.shadow.setScale(1.18, 1.05);
    } else if (actor.motion === "lieDown") {
      actor.body.rotation = -0.58;
      actor.face.rotation = -0.42;
      actor.body.scaleX = SPRITE_SCALE * 1.18;
      actor.body.scaleY = SPRITE_SCALE * 0.82;
      actor.body.y = 11;
      actor.face.y = 8;
      actor.shadow.setScale(1.35, 1.05);
    } else if (actor.motion === "inspect") {
      actor.body.rotation = 0.12 + wave * 0.035;
      actor.face.rotation = 0.18 + wave * 0.03;
      actor.face.y = -5;
    } else if (actor.motion === "wiggle" || actor.motion === "happyHold" || actor.motion === "pickedUp") {
      actor.body.rotation = Phaser.Math.Clamp(pullX / 220, -0.24, 0.24) + wave * 0.11;
      actor.face.rotation = actor.body.rotation * 0.45;
      actor.body.scaleX = SPRITE_SCALE * (1 + pull * 0.18);
      actor.body.scaleY = SPRITE_SCALE * (1 + pull * 0.18);
      actor.face.scaleX = SPRITE_SCALE * (1 + pull * 0.09);
      actor.face.scaleY = SPRITE_SCALE * (1 + pull * 0.12);
      actor.body.y = -16 + wave * 2;
      actor.face.y = -20 + wave * 2;
      actor.shadow.setScale(0.68, 0.72);
      actor.shadow.setAlpha(0.1);
    } else if (actor.motion === "dropLand") {
      actor.body.scaleX = SPRITE_SCALE * 1.12;
      actor.body.scaleY = SPRITE_SCALE * 0.88;
      actor.body.y = 8;
      actor.face.y = 2;
    } else {
      const breathing = Math.sin(elapsed / 520) * 0.02;
      actor.body.scaleY = SPRITE_SCALE * (1 + breathing);
      actor.face.scaleY = SPRITE_SCALE * (1 + breathing);
    }
  }

  private setExpression(actor: MalkongActor, expression: MalkongExpression) {
    const faceKey = `malkong-face-${actor.data.breedId}-${expression}`;
    this.ensureFaceTexture(faceKey, expression, actor.data.breedId);
    if (actor.face.texture.key !== faceKey) {
      actor.face.setTexture(faceKey);
    }
  }

  private showSpeech(actor: MalkongActor, text: string, time: number, duration: number) {
    actor.bubbleText.setText(text);
    const w = Math.ceil(actor.bubbleText.width) + 22;
    const h = Math.ceil(actor.bubbleText.height) + 16;

    actor.bubbleBg.clear();
    actor.bubbleBg.fillStyle(0xfffaf1, 1);
    actor.bubbleBg.fillRoundedRect(-w / 2, -h / 2, w, h, 9);
    actor.bubbleBg.fillTriangle(-7, h / 2 - 1, 7, h / 2 - 1, 0, h / 2 + 9);
    actor.bubbleBg.lineStyle(2.5, 0xcfa68f, 1);
    actor.bubbleBg.strokeRoundedRect(-w / 2, -h / 2, w, h, 9);

    actor.bubble.y = -52 - h / 2;
    actor.bubbleUntil = time + duration;
    actor.bubble.setVisible(true);
    this.tweens.add({ targets: actor.bubble, alpha: 1, duration: 150 });
  }

  private pickChatter(actor: MalkongActor) {
    const ambient: Record<MalkongPersonality, string[]> = {
      cheerful: ["폴짝!", "오늘 기분 좋아~", "같이 놀자!"],
      shy: ["…안녕", "여기 있어도 돼?", "조용히 있을게"],
      sleepy: ["...쿨", "졸려어", "조금만 잘게"],
      curious: ["저건 뭐지?", "킁킁", "탐험 가자"],
      foodie: ["냠냠", "간식 있어?", "배고파아"]
    };
    const lines = getBreedProfile(actor.data.breedId).lines;
    const pool = [...lines, ...(ambient[actor.data.personality] ?? [])];
    return Phaser.Math.RND.pick(pool);
  }

  private createAreaBackground(areaId: HouseAreaId) {
    for (const item of this.backgroundObjects) {
      item.destroy();
    }
    this.backgroundObjects = [];

    if (areaId === "yard") {
      this.createYard();
    } else if (areaId === "kitchen") {
      this.createKitchen();
    } else if (areaId === "bedroom") {
      this.createBedroom();
    } else {
      this.createCozyRoom();
    }
    this.createEmotionWash();
  }

  private createEmotionWash() {
    if (!this.emotion) {
      return;
    }

    const colors: Record<EmotionTag, number> = {
      joy: 0xfff4aa,
      tired: 0xd9c7f0,
      sad: 0xc9ddf2,
      anxious: 0xf4d1c8,
      calm: 0xd9f0dd,
      hopeful: 0xffe0a8
    };

    const wash = this.add.rectangle(0, 0, WORLD_WIDTH, WORLD_HEIGHT, colors[this.emotion], 0.13).setOrigin(0);
    wash.setDepth(1);
    this.backgroundObjects.push(wash);
  }

  private createCozyRoom() {
    const g = this.add.graphics();
    this.backgroundObjects.push(g);

    g.fillStyle(0xfff1df, 1);
    g.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

    g.fillStyle(0xf7d3bf, 1);
    g.fillRoundedRect(22, 24, WORLD_WIDTH - 44, 158, 18);
    g.fillStyle(0xfffbef, 1);
    g.fillRoundedRect(40, 42, 136, 98, 12);
    g.fillStyle(0xb9d9d1, 1);
    g.fillRoundedRect(51, 52, 114, 76, 8);
    g.lineStyle(4, 0xffffff, 0.8);
    g.lineBetween(108, 52, 108, 128);
    g.lineBetween(51, 90, 165, 90);

    g.fillStyle(0xf3a7b4, 0.92);
    g.fillRoundedRect(36, 42, 18, 102, 8);
    g.fillRoundedRect(162, 42, 18, 102, 8);

    g.fillStyle(0xd7a678, 1);
    g.fillRoundedRect(284, 68, 154, 18, 7);
    g.fillRoundedRect(304, 116, 132, 18, 7);
    g.fillStyle(0xfff7de, 1);
    g.fillCircle(320, 55, 13);
    g.fillStyle(0x9dc7b0, 1);
    g.fillRoundedRect(370, 93, 42, 38, 10);

    g.fillStyle(0xe9c49a, 1);
    g.fillRect(0, FLOOR_TOP, WORLD_WIDTH, WORLD_HEIGHT - FLOOR_TOP);
    g.fillStyle(0xd9a06f, 0.38);
    for (let y = FLOOR_TOP + 22; y < WORLD_HEIGHT; y += 44) {
      g.fillRect(0, y, WORLD_WIDTH, 3);
    }
    g.lineStyle(1, 0xc78d5e, 0.22);
    for (let x = 34; x < WORLD_WIDTH; x += 68) {
      g.lineBetween(x, FLOOR_TOP, x + 24, WORLD_HEIGHT);
    }

    g.fillStyle(0xfff7e8, 0.78);
    g.fillRoundedRect(30, 196, WORLD_WIDTH - 60, 24, 12);
  }

  private createYard() {
    const g = this.add.graphics();
    this.backgroundObjects.push(g);

    g.fillStyle(0xfff3d6, 1);
    g.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    g.fillStyle(0x9dc7b0, 1);
    g.fillRoundedRect(18, 36, WORLD_WIDTH - 36, 150, 22);
    g.fillStyle(0xdff2c8, 1);
    g.fillCircle(88, 92, 34);
    g.fillCircle(432, 104, 38);
    g.fillStyle(0xfff5bf, 1);
    g.fillCircle(440, 54, 26);

    g.fillStyle(0xb7d789, 1);
    g.fillRect(0, FLOOR_TOP, WORLD_WIDTH, WORLD_HEIGHT - FLOOR_TOP);
    g.fillStyle(0x8cbe72, 0.45);
    for (let y = FLOOR_TOP + 18; y < WORLD_HEIGHT; y += 34) {
      for (let x = 12; x < WORLD_WIDTH; x += 38) {
        g.fillEllipse(x, y, 18, 5);
      }
    }

    g.fillStyle(0xf6d7a8, 1);
    g.fillRoundedRect(42, 210, WORLD_WIDTH - 84, 34, 16);
    g.fillStyle(0xd49b6f, 1);
    for (let x = 52; x < WORLD_WIDTH - 50; x += 38) {
      g.fillRoundedRect(x, 184, 12, 62, 5);
    }

    g.fillStyle(0xf3a7b4, 1);
    for (let x = 62; x < 180; x += 24) {
      g.fillCircle(x, 274, 8);
      g.fillStyle(0xfff1df, 1);
      g.fillCircle(x + 8, 268, 6);
      g.fillStyle(0xf3a7b4, 1);
    }
  }

  private createKitchen() {
    const g = this.add.graphics();
    this.backgroundObjects.push(g);

    g.fillStyle(0xf4fff6, 1);
    g.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    g.fillStyle(0xb7d8c0, 1);
    g.fillRoundedRect(28, 34, WORLD_WIDTH - 56, 148, 18);
    g.fillStyle(0xfffbef, 1);
    g.fillRoundedRect(52, 58, 116, 82, 10);
    g.fillStyle(0xf3a7b4, 1);
    g.fillRoundedRect(320, 58, 88, 106, 14);
    g.fillStyle(0xfffbef, 1);
    g.fillRoundedRect(332, 70, 64, 38, 8);

    g.fillStyle(0xf6d7a8, 1);
    g.fillRect(0, FLOOR_TOP, WORLD_WIDTH, WORLD_HEIGHT - FLOOR_TOP);
    g.fillStyle(0xe2b982, 0.6);
    for (let y = FLOOR_TOP + 20; y < WORLD_HEIGHT; y += 42) {
      g.fillRect(0, y, WORLD_WIDTH, 3);
    }

    g.fillStyle(0xfff7de, 1);
    g.fillRoundedRect(58, 224, 404, 58, 16);
    g.fillStyle(0xca916b, 1);
    g.fillRoundedRect(84, 244, 352, 26, 12);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(150, 238, 16);
    g.fillCircle(188, 238, 16);
    g.fillStyle(0xf3a7b4, 1);
    g.fillCircle(150, 238, 8);
    g.fillStyle(0x9dc7b0, 1);
    g.fillCircle(188, 238, 8);

    const title = this.add
      .text(WORLD_WIDTH / 2, 28, "말랑콩떡 부엌", {
        fontFamily: "sans-serif",
        fontSize: "20px",
        color: "#5d4037",
        fontStyle: "700"
      })
      .setOrigin(0.5, 0);
    this.backgroundObjects.push(title);
  }

  private createBedroom() {
    const g = this.add.graphics();
    this.backgroundObjects.push(g);

    g.fillStyle(0xfff0f5, 1);
    g.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    g.fillStyle(0xc9b7df, 1);
    g.fillRoundedRect(26, 34, WORLD_WIDTH - 52, 150, 20);
    g.fillStyle(0xfff7de, 1);
    g.fillCircle(420, 78, 30);
    g.fillStyle(0xf6d7a8, 1);
    g.fillRoundedRect(66, 74, 120, 78, 14);
    g.fillStyle(0xfffbef, 1);
    g.fillRoundedRect(78, 84, 96, 56, 10);

    g.fillStyle(0xe6c5d7, 1);
    g.fillRect(0, FLOOR_TOP, WORLD_WIDTH, WORLD_HEIGHT - FLOOR_TOP);
    g.fillStyle(0xd8abc4, 0.5);
    for (let y = FLOOR_TOP + 28; y < WORLD_HEIGHT; y += 48) {
      g.fillRect(0, y, WORLD_WIDTH, 3);
    }

    g.fillStyle(0x8f5262, 0.18);
    g.fillEllipse(250, 382, 330, 62);
    g.fillStyle(0xf3a7b4, 1);
    g.fillRoundedRect(112, 292, 296, 92, 22);
    g.fillStyle(0xffdce4, 1);
    g.fillRoundedRect(134, 270, 114, 42, 16);
    g.fillRoundedRect(252, 270, 114, 42, 16);
    g.fillStyle(0xfffbef, 1);
    g.fillRoundedRect(128, 324, 264, 50, 18);

    const title = this.add
      .text(WORLD_WIDTH / 2, 28, "말랑콩떡 침실", {
        fontFamily: "sans-serif",
        fontSize: "20px",
        color: "#5d4037",
        fontStyle: "700"
      })
      .setOrigin(0.5, 0);
    this.backgroundObjects.push(title);
  }

  private createDecor(items: PlacedDecor[]) {
    for (const decor of items) {
      const actor = this.createDecorActor(decor);
      this.decorActors.set(decor.instanceId, actor);
    }
  }

  private createDecorActor(decor: PlacedDecor): DecorActor {
    const item = getDecorItem(decor.itemId);
    const x = (decor.x / 100) * WORLD_WIDTH;
    const y = FLOOR_TOP + ((decor.y / 100) * (WORLD_HEIGHT - FLOOR_TOP));
    const graphics = this.add.graphics();

    if (decor.itemId === "round-rug") {
      graphics.fillStyle(item.color, 1);
      graphics.fillEllipse(0, 0, 142, 58);
      graphics.lineStyle(4, item.accent, 0.9);
      graphics.strokeEllipse(0, 0, 120, 40);
      graphics.lineStyle(2, 0xffffff, 0.45);
      graphics.strokeEllipse(0, 0, 92, 26);
    } else if (decor.itemId === "bean-cushion") {
      graphics.fillStyle(0x8f5262, 0.22);
      graphics.fillEllipse(0, 12, 84, 22);
      graphics.fillStyle(item.color, 1);
      graphics.fillRoundedRect(-44, -22, 88, 42, 18);
      graphics.fillStyle(item.accent, 1);
      graphics.fillRoundedRect(-29, -12, 58, 22, 11);
    } else if (decor.itemId === "leaf-plant") {
      graphics.fillStyle(item.accent, 1);
      graphics.fillRoundedRect(-16, 13, 32, 26, 6);
      graphics.fillStyle(item.color, 1);
      graphics.fillEllipse(-13, 0, 26, 44);
      graphics.fillEllipse(13, -10, 26, 52);
      graphics.fillEllipse(4, 7, 30, 38);
      graphics.lineStyle(2, 0xffffff, 0.38);
      graphics.lineBetween(0, -22, 0, 31);
    } else {
      graphics.fillStyle(0x8f624a, 0.22);
      graphics.fillEllipse(0, 25, 106, 24);
      graphics.fillStyle(item.color, 1);
      graphics.fillRoundedRect(-50, -18, 100, 34, 8);
      graphics.fillStyle(item.accent, 1);
      graphics.fillRoundedRect(-38, -29, 76, 21, 7);
      graphics.fillStyle(0x8f624a, 1);
      graphics.fillRect(-36, 13, 9, 28);
      graphics.fillRect(27, 13, 9, 28);
    }

    const label = this.add
      .text(0, -48, item.name, {
        fontFamily: COZY_FONT,
        fontSize: "12px",
        color: "#5d4037",
        fontStyle: "700",
        backgroundColor: "#fffaf1",
        padding: { x: 6, y: 3 }
      })
      .setOrigin(0.5)
      .setResolution(TEXT_RESOLUTION)
      .setVisible(false);

    const container = this.add.container(x, y, [graphics, label]);
    container.setSize(120, 90);
    container.setInteractive({ draggable: true, useHandCursor: true });
    container.setDepth(y - 5);
    this.input.setDraggable(container);

    const actor: DecorActor = {
      data: decor,
      container,
      label,
      anchorX: x,
      anchorY: y
    };

    container.on("pointerover", () => label.setVisible(this.mode === "decorate"));
    container.on("pointerout", () => label.setVisible(false));
    container.on("pointerdown", () => {
      if (this.mode === "decorate") {
        label.setVisible(true);
        platformBridge.haptic?.("light");
      }
    });
    container.on("drag", (_pointer: Phaser.Input.Pointer, dragX: number, dragY: number) => {
      if (this.mode !== "decorate") {
        return;
      }
      actor.anchorX = Phaser.Math.Clamp(dragX, 34, WORLD_WIDTH - 34);
      actor.anchorY = Phaser.Math.Clamp(dragY, FLOOR_TOP + 28, WORLD_HEIGHT - 34);
      container.x = actor.anchorX;
      container.y = actor.anchorY;
      container.setDepth(container.y - 5);
    });
    container.on("dragend", () => {
      if (this.mode !== "decorate") {
        return;
      }
      label.setVisible(false);
      this.onDecorPlacementChange(
        decor.instanceId,
        Math.round((container.x / WORLD_WIDTH) * 100),
        Math.round(((container.y - FLOOR_TOP) / (WORLD_HEIGHT - FLOOR_TOP)) * 100)
      );
    });

    return actor;
  }

  private createActors(malkongs: Malkong[]) {
    for (const malkong of malkongs) {
      const actor = this.createActor(malkong);
      this.actors.set(malkong.id, actor);
    }
  }

  private createActor(malkong: Malkong): MalkongActor {
    const textureKey = `malkong-${malkong.breedId}`;
    const initialExpression = malkong.currentExpression ?? "neutral";
    const faceKey = `malkong-face-${malkong.breedId}-${initialExpression}`;
    this.ensureTextures(malkong, textureKey);
    this.ensureFaceTexture(faceKey, initialExpression, malkong.breedId);

    const x = (malkong.x / 100) * WORLD_WIDTH;
    const y = FLOOR_TOP + ((malkong.y / 100) * (WORLD_HEIGHT - FLOOR_TOP));
    const shadow = this.add.ellipse(0, 31, 50, 13, 0x8b6b5b, 0.18);
    const body = this.add.image(0, 0, textureKey).setScale(SPRITE_SCALE).setOrigin(0.5, 0.62);
    const face = this.add.image(0, -3, faceKey).setScale(SPRITE_SCALE).setOrigin(0.5, 0.62);
    const bubbleBg = this.add.graphics();
    const bubbleText = this.add
      .text(0, 0, "", {
        fontFamily: COZY_FONT,
        fontSize: "13px",
        color: "#5d4037",
        align: "center",
        fontStyle: "700",
        wordWrap: { width: 158 }
      })
      .setOrigin(0.5)
      .setResolution(TEXT_RESOLUTION);
    const bubble = this.add.container(0, -64, [bubbleBg, bubbleText]).setVisible(false).setAlpha(0);
    const container = this.add.container(x, y, [shadow, body, face, bubble]);

    container.setSize(84, 92);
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
      homeX: x,
      homeY: y,
      motion: malkong.currentMotion ?? "idle",
      expression: initialExpression,
      stateStartedAt: this.time.now,
      stateUntil: this.time.now + 900,
      nextMoveAt: this.time.now + Phaser.Math.Between(5000, 11000),
      nextActionAt: this.time.now + Phaser.Math.Between(7000, 15000),
      nextChatterAt: this.time.now + Phaser.Math.Between(4000, 9000),
      isDragging: false,
      didDrag: false,
      bubble,
      bubbleBg,
      bubbleText,
      bubbleUntil: 0
    };

    container.on("pointerdown", () => {
      actor.isDragging = true;
      actor.bubble.setVisible(false);
      actor.bubble.setAlpha(0);
      actor.bubbleUntil = 0;
      actor.anchorX = container.x;
      actor.anchorY = container.y;
      actor.targetX = container.x;
      actor.targetY = container.y;
      actor.didDrag = false;
      this.setActorState(actor, "pickedUp", "surprised", this.time.now, 500);
      platformBridge.haptic?.("light");
    });

    container.on("drag", (_pointer: Phaser.Input.Pointer, dragX: number, dragY: number) => {
      actor.anchorX = Phaser.Math.Clamp(dragX, 38, WORLD_WIDTH - 38);
      actor.anchorY = Phaser.Math.Clamp(dragY, FLOOR_TOP + 34, WORLD_HEIGHT - 38);
      actor.didDrag = true;
      container.x += (actor.anchorX - container.x) * 0.31;
      container.y += (actor.anchorY - container.y) * 0.31;
    });

    container.on("dragend", () => {
      actor.isDragging = false;
      actor.targetX = actor.anchorX;
      actor.targetY = actor.anchorY;
      this.setActorState(actor, "dropLand", "flustered", this.time.now, 420);
      actor.nextMoveAt = this.time.now + Phaser.Math.Between(6000, 11000);

      this.onPlacementChange(
        malkong.id,
        Math.round((actor.targetX / WORLD_WIDTH) * 100),
        Math.round(((actor.targetY - FLOOR_TOP) / (WORLD_HEIGHT - FLOOR_TOP)) * 100)
      );
    });

    container.on("pointerup", () => {
      if (!actor.isDragging && !actor.didDrag) {
        this.onMalkongInteract(malkong.id);
        this.setActorState(actor, "hop", actor.data.affection > 20 ? "delighted" : "happy", this.time.now, 650);
        this.showSpeech(actor, Phaser.Math.RND.pick(getBreedProfile(malkong.breedId).lines), this.time.now, 2600);
      }
    });

    return actor;
  }

  private onShowTreat(data: { icon: string; malkongX: number; malkongY: number }) {
    const worldX = (data.malkongX / 100) * WORLD_WIDTH;
    const worldY = FLOOR_TOP + (data.malkongY / 100) * (WORLD_HEIGHT - FLOOR_TOP);
    const txt = this.add.text(worldX, worldY - 24, data.icon, { fontSize: "34px" })
      .setOrigin(0.5)
      .setDepth(600);
    this.tweens.add({
      targets: txt,
      y: worldY - 96,
      alpha: 0,
      duration: 1200,
      ease: "Power2",
      onComplete: () => txt.destroy()
    });
  }

  private ensureTextures(malkong: Malkong, textureKey: string) {
    if (this.textures.exists(textureKey)) {
      return;
    }

    const profile = getBreedProfile(malkong.breedId);
    const canvas = this.textures.createCanvas(textureKey, SPRITE_SIZE, SPRITE_SIZE);
    if (!canvas) {
      return;
    }

    const ctx = canvas.getContext();
    ctx.imageSmoothingEnabled = false;
    drawPixelMalkong(ctx, profile.render);
    canvas.refresh();
  }

  private ensureFaceTexture(textureKey: string, expression: MalkongExpression, breedId?: MalkongBreedId) {
    if (this.textures.exists(textureKey)) {
      return;
    }

    const canvas = this.textures.createCanvas(textureKey, SPRITE_SIZE, SPRITE_SIZE);
    if (!canvas) {
      return;
    }

    const ctx = canvas.getContext();
    ctx.imageSmoothingEnabled = false;
    drawPixelExpression(ctx, expression, breedId);
    canvas.refresh();
  }
}

// ─── Pixel-art character drawing ─────────────────────────────────────────────
// Grid: PX=4 → each art pixel = 4 screen pixels → 32×32 grid on 128×128 canvas.
const PX = 4;
const CHEEK_PX = "#f4aab8";
const EYE_DARK = "#3a2828";
const EYE_SHINE = "#ffffff";

type RenderProfile = ReturnType<typeof getBreedProfile>["render"];

function px(ctx: CanvasRenderingContext2D, gx: number, gy: number, gw: number, gh: number, c: string) {
  ctx.fillStyle = c;
  ctx.fillRect(gx * PX, gy * PX, gw * PX, gh * PX);
}

function drawPixelMalkong(ctx: CanvasRenderingContext2D, render: RenderProfile) {
  ctx.clearRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  const O = render.outline, W = render.body, B = render.belly, A = render.accent;
  if (render.ear === "long")    return drawRabbitArt(ctx, O, W, B, A);
  if (render.ear === "floppy")  return drawFluffyDogArt(ctx, O, W, B, A, render.pattern);
  if (render.ear === "upright") return drawUprightDogArt(ctx, O, W, B, A, render.pattern);
  if (render.ear === "penguin") return drawPenguinArt(ctx, O, W, B, A);
  /* "pointy" = cat */          return drawCatArt(ctx, O, W, B, A, render.pattern);
}

// ── RABBIT (long upright ears, round oval body, visible torso + tail) ─────────
function drawRabbitArt(ctx: CanvasRenderingContext2D, O: string, W: string, B: string, A: string) {
  // Left ear: cols 6-9, rows 0-11
  px(ctx, 6, 0, 4, 12, W);
  px(ctx, 6, 1, 2, 10, A);      // pink inner strip
  px(ctx, 6, 0, 4, 1, O);       // ear top
  px(ctx, 5, 0, 1, 12, O);      // ear left edge
  px(ctx, 9, 0, 1, 12, O);      // ear right edge

  // Right ear: cols 19-22, rows 0-11
  px(ctx, 19, 0, 4, 12, W);
  px(ctx, 21, 1, 2, 10, A);     // pink inner
  px(ctx, 19, 0, 4, 1, O);      // ear top
  px(ctx, 18, 0, 1, 12, O);     // ear left edge
  px(ctx, 23, 0, 1, 12, O);     // ear right edge

  // Head oval — 3 nested rects
  px(ctx, 7, 8, 14, 14, W);     // core
  px(ctx, 5, 9, 18, 12, W);     // mid
  px(ctx, 4, 10, 20, 10, W);    // wide

  // Belly patch
  px(ctx, 10, 16, 10, 6, B);

  // Cheeks
  px(ctx, 5, 16, 4, 2, CHEEK_PX);
  px(ctx, 21, 16, 4, 2, CHEEK_PX);

  // Nose
  px(ctx, 13, 18, 4, 2, A);

  // Torso / body
  px(ctx, 9, 21, 12, 7, W);
  px(ctx, 8, 22, 14, 5, W);

  // Front paws
  px(ctx, 9, 27, 5, 3, W);
  px(ctx, 18, 27, 5, 3, W);

  // Fluffy tail (right side, behind body)
  px(ctx, 23, 21, 5, 6, W);
  px(ctx, 24, 19, 4, 4, W);     // tail fluff top
  px(ctx, 25, 18, 3, 2, B);     // tail highlight

  // Head outline
  px(ctx, 7, 8, 14, 1, O);      // head top
  px(ctx, 7, 21, 14, 1, O);     // head/torso junction
  px(ctx, 5, 9, 1, 12, O);      // left
  px(ctx, 22, 9, 1, 12, O);     // right
  px(ctx, 4, 10, 1, 10, O);     // left wider
  px(ctx, 23, 10, 1, 10, O);    // right wider

  // Torso outline bottom
  px(ctx, 9, 29, 14, 1, O);
  px(ctx, 8, 22, 1, 7, O);
  px(ctx, 23, 22, 1, 7, O);
}

// ── CAT (pointy ears, round compact face, slim tail) ──────────────────────────
function drawCatArt(ctx: CanvasRenderingContext2D, O: string, W: string, B: string, A: string, pattern: string | null) {
  // Left pointy ear: tip cols 5-6 row 0, base cols 4-9 rows 1-6
  px(ctx, 5, 0, 3, 1, W);
  px(ctx, 4, 1, 5, 5, W);
  px(ctx, 5, 0, 3, 3, A);       // inner ear
  px(ctx, 5, 0, 3, 1, O);       // tip outline
  px(ctx, 4, 1, 1, 5, O);       // left edge
  px(ctx, 9, 1, 1, 5, O);       // right edge

  // Right pointy ear: tip cols 22-24 row 0, base cols 19-23 rows 1-6
  px(ctx, 22, 0, 3, 1, W);
  px(ctx, 19, 1, 5, 5, W);
  px(ctx, 22, 0, 3, 3, A);
  px(ctx, 22, 0, 3, 1, O);
  px(ctx, 19, 1, 1, 5, O);
  px(ctx, 24, 1, 1, 5, O);

  // Head oval
  px(ctx, 6, 4, 16, 16, W);     // core
  px(ctx, 4, 5, 20, 14, W);     // mid
  px(ctx, 3, 6, 22, 12, W);     // wide

  // Muzzle
  px(ctx, 9, 14, 12, 6, B);

  // Tuxedo white chest stripe
  if (pattern === "tuxedo") {
    px(ctx, 10, 6, 8, 10, B);
  }
  // Calico patches
  if (pattern === "calico") {
    px(ctx, 5, 7, 7, 6, A);
    px(ctx, 19, 12, 7, 7, O);
  }

  // Cheeks
  px(ctx, 4, 14, 4, 2, CHEEK_PX);
  px(ctx, 22, 14, 4, 2, CHEEK_PX);

  // Nose
  px(ctx, 13, 16, 4, 2, A);

  // Whisker dots
  px(ctx, 5, 15, 2, 2, O);
  px(ctx, 23, 15, 2, 2, O);

  // Torso
  px(ctx, 8, 20, 14, 8, W);
  px(ctx, 7, 21, 16, 6, W);

  // Slim tail: cols 23-25, rows 20-30 with curl at bottom
  px(ctx, 24, 20, 3, 8, W);
  px(ctx, 22, 27, 5, 3, W);     // tail curl going left
  px(ctx, 20, 28, 4, 2, W);     // curl tip
  px(ctx, 25, 20, 1, 8, O);     // tail right edge
  px(ctx, 23, 20, 1, 1, O);     // tail top

  // Paws
  px(ctx, 9, 27, 5, 3, W);
  px(ctx, 18, 27, 5, 3, W);

  // Head outline
  px(ctx, 6, 4, 16, 1, O);
  px(ctx, 6, 19, 16, 1, O);
  px(ctx, 4, 5, 1, 14, O);
  px(ctx, 22, 5, 1, 14, O);
  px(ctx, 3, 6, 1, 12, O);
  px(ctx, 23, 6, 1, 12, O);
}

// ── FLUFFY DOG (floppy ears, big round head, fluffy tail) ─────────────────────
function drawFluffyDogArt(ctx: CanvasRenderingContext2D, O: string, W: string, B: string, A: string, pattern: string | null) {
  // Left floppy ear: cols 0-4, rows 6-18
  px(ctx, 0, 6, 5, 13, W);
  px(ctx, 1, 7, 3, 11, A);      // ear inner tint
  px(ctx, 0, 6, 5, 1, O);       // ear top
  px(ctx, 0, 6, 1, 13, O);      // ear left
  px(ctx, 5, 7, 1, 12, O);      // ear inner edge
  px(ctx, 0, 18, 5, 1, O);      // ear bottom

  // Right floppy ear: cols 23-27, rows 6-18
  px(ctx, 23, 6, 5, 13, W);
  px(ctx, 24, 7, 3, 11, A);
  px(ctx, 23, 6, 5, 1, O);
  px(ctx, 27, 6, 1, 13, O);
  px(ctx, 23, 7, 1, 12, O);
  px(ctx, 23, 18, 5, 1, O);

  // Large round head
  px(ctx, 4, 2, 20, 20, W);     // core
  px(ctx, 2, 4, 24, 16, W);     // wide
  px(ctx, 1, 6, 26, 12, W);     // widest

  // Muzzle
  px(ctx, 8, 15, 13, 7, B);

  // Cheeks
  px(ctx, 3, 14, 4, 2, CHEEK_PX);
  px(ctx, 22, 14, 4, 2, CHEEK_PX);

  // Spots pattern (poodle)
  if (pattern === "spots") {
    px(ctx, 5, 5, 5, 4, A);
    px(ctx, 18, 10, 5, 4, A);
  }

  // Big dog nose
  px(ctx, 10, 17, 9, 3, O);
  px(ctx, 11, 17, 7, 2, A);     // nostril highlight

  // Torso
  px(ctx, 7, 21, 14, 7, W);
  px(ctx, 6, 22, 16, 5, W);

  // Fluffy tail
  px(ctx, 22, 19, 6, 9, W);
  px(ctx, 24, 17, 5, 5, W);     // tail fluff
  px(ctx, 25, 16, 4, 3, B);     // tail highlight

  // Front paws
  px(ctx, 8, 27, 5, 3, W);
  px(ctx, 18, 27, 5, 3, W);

  // Head outline
  px(ctx, 4, 2, 20, 1, O);
  px(ctx, 4, 21, 20, 1, O);
  px(ctx, 2, 4, 1, 17, O);
  px(ctx, 26, 4, 1, 17, O);
  px(ctx, 1, 6, 1, 14, O);
  px(ctx, 27, 6, 1, 14, O);
}

// ── UPRIGHT DOG (triangular ears, shiba/husky/corgi patterns, curl tail) ──────
function drawUprightDogArt(ctx: CanvasRenderingContext2D, O: string, W: string, B: string, A: string, pattern: string | null) {
  // Left triangular ear: tip cols 4-5 row 0, base cols 3-9 rows 1-8
  px(ctx, 4, 0, 3, 1, W);       // tip
  px(ctx, 3, 1, 5, 7, W);       // body
  px(ctx, 3, 0, 5, 1, O);       // top
  px(ctx, 2, 0, 1, 8, O);       // left edge
  px(ctx, 8, 0, 1, 8, O);       // right edge

  // Right triangular ear: tip cols 22-24 row 0, base cols 19-25 rows 1-8
  px(ctx, 23, 0, 3, 1, W);
  px(ctx, 22, 1, 5, 7, W);
  px(ctx, 22, 0, 5, 1, O);
  px(ctx, 21, 0, 1, 8, O);
  px(ctx, 27, 0, 1, 8, O);

  // Head body
  px(ctx, 5, 6, 18, 16, W);     // core
  px(ctx, 3, 7, 22, 14, W);     // wide
  px(ctx, 2, 9, 24, 10, W);     // widest

  // Husky/mask pattern: darker eye patches
  if (pattern === "husky" || pattern === "mask") {
    px(ctx, 4, 10, 8, 6, A);    // left eye area
    px(ctx, 18, 10, 8, 6, A);   // right eye area
  }

  // Cheeks / corgi pattern
  if (pattern === "cheeks") {
    px(ctx, 3, 14, 7, 4, CHEEK_PX);
    px(ctx, 20, 14, 7, 4, CHEEK_PX);
  } else {
    px(ctx, 4, 16, 4, 2, CHEEK_PX);
    px(ctx, 22, 16, 4, 2, CHEEK_PX);
  }

  // Muzzle
  px(ctx, 9, 17, 11, 5, B);

  // Dog nose
  px(ctx, 11, 17, 7, 3, O);
  px(ctx, 12, 17, 5, 2, A);

  // Torso
  px(ctx, 8, 21, 14, 7, W);
  px(ctx, 7, 22, 16, 5, W);

  // Curl tail (shiba/corgi style)
  px(ctx, 22, 19, 7, 5, W);     // tail base
  px(ctx, 25, 15, 5, 6, W);     // curl up
  px(ctx, 28, 14, 3, 5, W);     // curl tip right
  px(ctx, 26, 14, 3, 2, B);     // tail highlight

  // Front paws
  px(ctx, 9, 27, 5, 3, W);
  px(ctx, 18, 27, 5, 3, W);

  // Head outline
  px(ctx, 5, 6, 18, 1, O);
  px(ctx, 5, 21, 18, 1, O);
  px(ctx, 3, 7, 1, 14, O);
  px(ctx, 23, 7, 1, 14, O);
  px(ctx, 2, 9, 1, 11, O);
  px(ctx, 25, 9, 1, 11, O);
}

// ── PENGUIN (tall oval body, white belly, orange beak, wing flippers) ─────────
function drawPenguinArt(ctx: CanvasRenderingContext2D, O: string, W: string, B: string, A: string) {
  const BEAK = "#f0a830";

  // Tall oval body
  px(ctx, 7, 0, 14, 30, W);
  px(ctx, 5, 1, 18, 28, W);
  px(ctx, 3, 3, 22, 24, W);

  // White belly (tall oval)
  px(ctx, 10, 3, 8, 24, B);
  px(ctx, 9, 4, 10, 22, B);

  // Eyes (on dark body sides)
  px(ctx, 5, 6, 5, 5, B);       // left eye white
  px(ctx, 7, 7, 2, 2, O);       // left pupil
  px(ctx, 18, 6, 5, 5, B);      // right eye white
  px(ctx, 19, 7, 2, 2, O);      // right pupil

  // Beak
  px(ctx, 12, 12, 6, 5, BEAK);
  px(ctx, 13, 15, 4, 2, "#c87820"); // lower beak

  // Cheeks
  px(ctx, 5, 12, 4, 2, CHEEK_PX);
  px(ctx, 21, 12, 4, 2, CHEEK_PX);

  // Wing flippers
  px(ctx, 0, 8, 5, 14, A);
  px(ctx, 0, 8, 5, 1, O);       // wing top
  px(ctx, 0, 21, 5, 1, O);      // wing bottom
  px(ctx, 0, 9, 1, 12, O);      // wing outer edge
  px(ctx, 23, 8, 5, 14, A);
  px(ctx, 23, 8, 5, 1, O);
  px(ctx, 23, 21, 5, 1, O);
  px(ctx, 27, 9, 1, 12, O);

  // Feet
  px(ctx, 9, 28, 5, 3, A);
  px(ctx, 16, 28, 5, 3, A);

  // Body outline
  px(ctx, 7, 0, 14, 1, O);      // top
  px(ctx, 7, 30, 14, 1, O);     // bottom
  px(ctx, 5, 1, 1, 28, O);      // left
  px(ctx, 22, 1, 1, 28, O);     // right
  px(ctx, 3, 3, 1, 24, O);      // wider left
  px(ctx, 24, 3, 1, 24, O);     // wider right
}

// ── Pixel-art expression overlay ──────────────────────────────────────────────
// Eye positions (art-grid, 32×32 canvas):
//   Left eye: gx=10, gy=14   Right eye: gx=18, gy=14   Mouth: gx=14, gy=20
function drawPixelExpression(ctx: CanvasRenderingContext2D, expression: MalkongExpression, breedId?: MalkongBreedId) {
  ctx.clearRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);

  const isPenguin = breedId === "snow-penguin";
  const ELX = isPenguin ? 8 : 10;
  const ERX = isPenguin ? 18 : 18;
  const EYY = isPenguin ? 9 : 14;
  const MX  = isPenguin ? 12 : 14;
  const MY  = isPenguin ? 14 : 20;
  const MOUTH = "#c06070";
  const ZZZ = "#aab8cc";
  const SWEAT = "#c0ddf0";
  const SPARKLE = "#ffe87a";
  const ELLIPSIS = "#a09088";

  // ── Eyes ──
  switch (expression) {
    case "sleepy":
    case "relaxed":
    case "full":
      // Horizontal dash
      px(ctx, ELX, EYY, 3, 1, EYE_DARK);
      px(ctx, ERX, EYY, 3, 1, EYE_DARK);
      break;
    case "happy":
      // Upward squint arc
      px(ctx, ELX, EYY, 3, 1, EYE_DARK);
      px(ctx, ELX + 1, EYY - 1, 2, 1, EYE_DARK);
      px(ctx, ERX, EYY, 3, 1, EYE_DARK);
      px(ctx, ERX, EYY - 1, 2, 1, EYE_DARK);
      break;
    case "delighted":
      // Shiny round 3×3 eyes
      px(ctx, ELX, EYY - 1, 3, 3, EYE_DARK);
      px(ctx, ELX, EYY - 1, 1, 1, EYE_SHINE);
      px(ctx, ERX, EYY - 1, 3, 3, EYE_DARK);
      px(ctx, ERX, EYY - 1, 1, 1, EYE_SHINE);
      break;
    case "surprised":
      // Wide-open 4×4 eyes
      px(ctx, ELX - 1, EYY - 2, 4, 4, EYE_DARK);
      px(ctx, ELX - 1, EYY - 2, 1, 1, EYE_SHINE);
      px(ctx, ERX - 1, EYY - 2, 4, 4, EYE_DARK);
      px(ctx, ERX - 1, EYY - 2, 1, 1, EYE_SHINE);
      break;
    case "flustered":
      // Wide-open 4×4 eyes
      px(ctx, ELX - 1, EYY - 2, 4, 4, EYE_DARK);
      px(ctx, ELX - 1, EYY - 2, 1, 1, EYE_SHINE);
      px(ctx, ERX - 1, EYY - 2, 4, 4, EYE_DARK);
      px(ctx, ERX - 1, EYY - 2, 1, 1, EYE_SHINE);
      // Sweat drop top-right
      px(ctx, 24, 6, 2, 3, SWEAT);
      px(ctx, 25, 4, 1, 3, SWEAT);
      break;
    case "grumpy":
      // Squinted + wide brow
      px(ctx, ELX - 1, EYY - 1, 4, 1, EYE_DARK); // brow
      px(ctx, ELX, EYY, 3, 1, EYE_DARK);
      px(ctx, ERX - 1, EYY - 1, 4, 1, EYE_DARK); // brow
      px(ctx, ERX, EYY, 3, 1, EYE_DARK);
      // Small tear under left eye
      px(ctx, ELX, EYY + 2, 2, 2, SWEAT);
      break;
    default:
      // Normal dot eyes with shine
      px(ctx, ELX, EYY, 3, 3, EYE_DARK);
      px(ctx, ELX, EYY, 1, 1, EYE_SHINE);
      px(ctx, ERX, EYY, 3, 3, EYE_DARK);
      px(ctx, ERX, EYY, 1, 1, EYE_SHINE);
  }

  // ── Mouth ──
  switch (expression) {
    case "happy":
    case "delighted":
      // U-shaped smile
      px(ctx, MX - 1, MY - 1, 1, 1, MOUTH);
      px(ctx, MX, MY, 4, 1, MOUTH);
      px(ctx, MX + 4, MY - 1, 1, 1, MOUTH);
      break;
    case "grumpy":
      // ∩-shaped frown
      px(ctx, MX - 1, MY + 2, 1, 1, MOUTH);
      px(ctx, MX, MY, 4, 1, MOUTH);
      px(ctx, MX + 4, MY + 2, 1, 1, MOUTH);
      break;
    case "surprised":
      // O mouth
      px(ctx, MX, MY - 1, 4, 1, MOUTH);
      px(ctx, MX - 1, MY, 1, 3, MOUTH);
      px(ctx, MX + 4, MY, 1, 3, MOUTH);
      px(ctx, MX, MY + 3, 4, 1, MOUTH);
      break;
    case "sleepy":
      // Wavy tiny
      px(ctx, MX, MY, 2, 1, MOUTH);
      px(ctx, MX + 2, MY + 1, 2, 1, MOUTH);
      break;
    case "full":
      // Neutral line + tongue
      px(ctx, MX, MY, 4, 1, MOUTH);
      px(ctx, MX + 1, MY + 1, 2, 2, "#f4aab8");  // tongue
      break;
    default:
      // Neutral line
      px(ctx, MX, MY, 4, 1, MOUTH);
  }

  // ── Per-expression extras ──
  if (expression === "sleepy") {
    // ZZZ bubbles upper-right
    px(ctx, 21, 8, 3, 1, ZZZ); px(ctx, 22, 7, 1, 1, ZZZ); px(ctx, 22, 6, 3, 1, ZZZ);
    px(ctx, 24, 5, 2, 1, ZZZ); px(ctx, 25, 4, 1, 1, ZZZ); px(ctx, 25, 3, 2, 1, ZZZ);
  }
  if (expression === "delighted") {
    // Star sparkles beside eyes
    px(ctx, 7, 13, 3, 1, SPARKLE);  px(ctx, 8, 12, 1, 3, SPARKLE);
    px(ctx, 22, 13, 3, 1, SPARKLE); px(ctx, 23, 12, 1, 3, SPARKLE);
  }
  if (expression === "expecting") {
    // Ellipsis above head
    px(ctx, 12, 6, 2, 2, ELLIPSIS);
    px(ctx, 15, 6, 2, 2, ELLIPSIS);
    px(ctx, 18, 6, 2, 2, ELLIPSIS);
  }
  if (expression === "surprised") {
    // Motion lines around eyes
    px(ctx, 6, 11, 3, 1, "#d0c0b0");
    px(ctx, 23, 11, 3, 1, "#d0c0b0");
    px(ctx, 14, 9, 4, 1, "#d0c0b0");
    px(ctx, 8, 10, 1, 3, "#d0c0b0");
    px(ctx, 22, 10, 1, 3, "#d0c0b0");
  }
  if (expression === "relaxed") {
    // Breath cloud upper-right
    px(ctx, 23, 7, 2, 1, "#c8ddd5");
    px(ctx, 25, 5, 2, 1, "#c8ddd5");
    px(ctx, 27, 3, 2, 1, "#c8ddd5");
  }

  // ── Blush cheeks ──
  if (expression === "happy" || expression === "delighted" || expression === "flustered") {
    px(ctx, 6, 18, 4, 2, CHEEK_PX);
    px(ctx, 22, 18, 4, 2, CHEEK_PX);
  }
}
