import Phaser from "phaser";
import { getBreedProfile, getDecorItem } from "../gameCatalog";
import { MALKONG_WORLD_PROFILES } from "../malkongWorld.generated";
import { FACE_ART, MALKONG_ART } from "../malkongArt";
import { platformBridge } from "../platformBridge";
import { MalangSoftBodyMesh } from "./softbody/MalangSoftBodyMesh";
import { DEFAULT_MALANG_PROFILE } from "./softbody/malangProfilePresets";
import type {
  EmotionTag,
  HomeType,
  HouseAreaId,
  Malkong,
  MalkongExpression,
  MalkongMotion,
  MalkongPersonality,
  PlacedDecor,
  WearableItemId
} from "../types";

interface SceneData {
  malkongs: Malkong[];
  placedDecor: PlacedDecor[];
  homeType: HomeType;
  playerName: string;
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
  body: Phaser.GameObjects.Mesh | Phaser.GameObjects.Image;
  softBody: MalangSoftBodyMesh;
  pokeWorldX: number;
  pokeWorldY: number;
  face: Phaser.GameObjects.Image;
  eyebrows: Phaser.GameObjects.Graphics;
  wearableLayer: Phaser.GameObjects.Container;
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
  // spring physics
  squash: number;
  squashVel: number;
  wobble: number;
  wobbleVel: number;
  faceOffY: number;
  faceOffVelY: number;
  dragVelX: number;
  dragVelY: number;
  lastDragX: number;
  lastDragY: number;
  lastDragTime: number;
  lastHopSquash: number;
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
const SPRITE_SCALE = 0.22;
// spring physics constants
const SQUASH_K = 60;
const SQUASH_D = 8;
const WOBBLE_K = 110;
const WOBBLE_D = 15;
const FACE_K = 200;
const FACE_D = 26;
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
  private homeType: HomeType = "studio";
  private playerName = "";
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

  preload() {
    this.load.on("loaderror", (file: Phaser.Loader.File) => {
      console.error("[malkong-art] failed to load:", file.key);
    });
    for (const [breedId, art] of Object.entries(MALKONG_ART)) {
      this.load.image(`malkong-${breedId}`, art.bodyAsset);
    }
    for (const [expression, asset] of Object.entries(FACE_ART)) {
      this.load.image(`malkong-face-${expression}`, asset);
    }
  }

  init(data: SceneData) {
    this.syncCallbacks(data);
    this.registry.set("malkongs", data.malkongs);
    this.registry.set("placedDecor", data.placedDecor);
    this.registry.set("homeType", data.homeType);
    this.registry.set("playerName", data.playerName);
    this.registry.set("currentArea", data.currentArea);
    this.registry.set("unlockedAreas", data.unlockedAreas);
    this.registry.set("emotion", data.emotion);
  }

  create() {
    this.cameras.main.setBackgroundColor("#fff1df");
    this.homeType = this.registry.get("homeType") as HomeType;
    this.playerName = (this.registry.get("playerName") as string | undefined) ?? "";
    this.currentArea = this.registry.get("currentArea") as HouseAreaId;
    this.unlockedAreas = this.registry.get("unlockedAreas") as HouseAreaId[];
    this.emotion = this.registry.get("emotion") as EmotionTag | undefined;
    this.createAreaBackground(this.currentArea);
    this.createFallbackTextures();
    this.createDecor(this.registry.get("placedDecor") as PlacedDecor[]);
    this.createActors(this.registry.get("malkongs") as Malkong[]);
    this.game.events.on("sync-room", this.syncData, this);
    this.game.events.on("show-treat", this.onShowTreat, this);
    this.game.events.on("show-evolution", this.onShowEvolution, this);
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

      // integrate spring physics
      actor.squashVel += (-SQUASH_K * (actor.squash - 1) - SQUASH_D * actor.squashVel) * t;
      actor.squash = Phaser.Math.Clamp(actor.squash + actor.squashVel * t, 0.55, 1.6);
      actor.wobbleVel += (-WOBBLE_K * actor.wobble - WOBBLE_D * actor.wobbleVel) * t;
      actor.wobble = Phaser.Math.Clamp(actor.wobble + actor.wobbleVel * t, -0.5, 0.5);
      actor.faceOffVelY += (-FACE_K * actor.faceOffY - FACE_D * actor.faceOffVelY) * t;
      actor.faceOffY = Phaser.Math.Clamp(actor.faceOffY + actor.faceOffVelY * t, -24, 24);

      // 손가락으로 누르는 동안은 계속 poke 지점을 다시 전달해야 눌린 채로 유지된다.
      // 드래그로 실제로 밀고 있을 때는(속도가 있을 때) 누르는 힘을 더 세게 줘서 몸이 밀리는 게
      // 뚜렷하게 보이게 한다 — 가만히 쥐고만 있을 때는 기본 세기 그대로.
      if (actor.isDragging) {
        const dragSpeed = Math.hypot(actor.dragVelX, actor.dragVelY);
        const pushBoost = 1 + Phaser.Math.Clamp(dragSpeed * 0.006, 0, 2.2);
        actor.softBody.applyPressFromWorld(
          actor.pokeWorldX,
          actor.pokeWorldY,
          undefined,
          actor.softBody.profile.pressStrength * pushBoost
        );
      }
      actor.softBody.update(t);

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
    this.game.events.off("show-evolution", this.onShowEvolution, this);
  }

  private syncCallbacks(data: SceneData) {
    this.homeType = data.homeType;
    this.playerName = data.playerName;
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
    const homeChanged = this.homeType !== data.homeType;
    const emotionChanged = this.emotion !== data.emotion;
    this.syncCallbacks(data);

    if (areaChanged || homeChanged || emotionChanged) {
      this.createAreaBackground(data.currentArea);
    }

    if (areaChanged || homeChanged) {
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
        this.syncActorVisuals(actor);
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
    const decors = [...this.decorActors.values()];
    if (decors.length === 0) return undefined;

    const personalityTags: Record<MalkongPersonality, string[]> = {
      cheerful: ["play", "social"],
      shy: ["hide", "rest", "warm"],
      sleepy: ["rest", "warm", "hide"],
      curious: ["inspect", "play"],
      foodie: ["food", "social"]
    };
    const areaTags: Partial<Record<HouseAreaId, string[]>> = {
      kitchen: ["food", "social"],
      bedroom: ["rest", "warm", "hide"],
      yard: ["inspect", "play"],
      garden: ["inspect", "play"],
      pool: ["play", "social"],
      atelier: ["inspect", "rest"],
      ballroom: ["play", "social"],
      "second-floor": ["rest", "inspect"],
      "third-floor": ["rest", "social"]
    };

    const weighted = decors.map((decor) => {
      const item = getDecorItem(decor.data.itemId);
      const tags = new Set(item.tags);
      let score = 1;
      for (const tag of personalityTags[actor.data.personality]) if (tags.has(tag as never)) score += 3;
      for (const tag of areaTags[this.currentArea] ?? []) if (tags.has(tag as never)) score += 2;
      if (decor.data.itemId === actor.data.favoriteDecor) score += 2;
      if (decor.data.itemId === "round-rug") score -= 1.5;
      score += Math.random() * 2.5;
      return { decor, score: Math.max(0.2, score) };
    });

    const total = weighted.reduce((sum, item) => sum + item.score, 0);
    let roll = Math.random() * total;
    for (const item of weighted) {
      roll -= item.score;
      if (roll <= 0) return item.decor;
    }
    return weighted[weighted.length - 1]?.decor;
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
    if (itemId === "low-table" || itemId === "snack-tray") return { x: -42, y: 40 };
    if (itemId === "round-rug" || itemId === "floor-pillow") return { x: 0, y: 4 };
    if (itemId === "bean-cushion" || itemId === "window-cushion") return { x: 0, y: 8 };
    if (itemId === "blanket-nest" || itemId === "cat-tunnel") return { x: 0, y: 10 };
    if (itemId === "toy-basket") return { x: -24, y: 34 };
    if (itemId === "book-stack" || itemId === "mini-lamp") return { x: -30, y: 36 };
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
      // spring impulses on motion transition
      if (motion === "hop") {
        actor.squashVel -= 0.42;
      } else if (motion === "sit") {
        actor.squashVel -= 0.22;
        actor.faceOffVelY += 3;
      } else if (motion === "pickedUp") {
        actor.squashVel += 0.55;
        actor.faceOffVelY -= 4;
      } else if (motion === "dropLand") {
        // velocity-based impulse applied by dragend, nothing here
      } else if (motion === "walk") {
        actor.squashVel -= 0.12;
      }
    }
    actor.motion = motion;
    actor.expression = expression;
    actor.stateUntil = Math.max(actor.stateUntil, time + duration);
    this.setExpression(actor, expression);
  }

  private applyMotion(actor: MalkongActor, time: number) {
    const elapsed = Math.max(0, time - actor.stateStartedAt);
    const wave = Math.sin(elapsed / 120);

    // spring-driven squash/stretch with volume conservation
    const sq = Phaser.Math.Clamp(actor.squash, 0.58, 1.58);
    const bsY = SPRITE_SCALE * sq;
    const bsX = SPRITE_SCALE / Math.sqrt(Math.max(0.1, sq));
    const rot = Phaser.Math.Clamp(actor.wobble, -0.38, 0.38);

    let bodyY = 0;
    let shadowSX = 1.0, shadowSY = 0.9, shadowA = 0.18;

    switch (actor.motion) {
      case "walk": {
        const bounce = Math.abs(Math.sin(elapsed / 150));
        bodyY = -bounce * 3;
        shadowSX = 1 - bounce * 0.08;
        shadowSY = 0.9 - bounce * 0.15;
        break;
      }
      case "hop": {
        const hop = Math.abs(Math.sin(elapsed / 170));
        if (hop < 0.12 && time - actor.lastHopSquash > 280) {
          actor.squashVel -= 0.36;
          actor.faceOffVelY += 3.5;
          actor.lastHopSquash = time;
          actor.softBody.applyFloorPulse(1);
        }
        bodyY = -hop * 14;
        shadowSX = 1 - hop * 0.22;
        shadowSY = 1 - hop * 0.28;
        break;
      }
      case "sit":
        bodyY = 8;
        shadowSX = 1.18; shadowSY = 1.05;
        break;
      case "lieDown":
        bodyY = 11;
        shadowSX = 1.35; shadowSY = 1.05;
        break;
      case "inspect":
        break;
      case "wiggle":
      case "happyHold":
      case "pickedUp":
        bodyY = -16 + wave * 2;
        shadowSX = 0.68; shadowSY = 0.72; shadowA = 0.1;
        break;
      default: {
        // idle: gentle breathing only when spring has settled
        if (Math.abs(actor.squash - 1) < 0.025 && Math.abs(actor.squashVel) < 0.04) {
          actor.squash = 1 + Math.sin(elapsed / 1800) * 0.022;
          actor.squashVel = 0;
        }
        break;
      }
    }

    // body rotation: wobble spring + motion-specific tilt
    let bodyRot = rot;
    let faceRot = rot * 0.55;
    if (actor.motion === "lieDown") {
      bodyRot = -0.58 + rot * 0.3;
      faceRot = -0.42 + rot * 0.2;
    } else if (actor.motion === "inspect") {
      bodyRot = 0.12 + wave * 0.035 + rot * 0.4;
      faceRot = 0.18 + wave * 0.03 + rot * 0.25;
    }

    const faceY = bodyY - 3 + actor.faceOffY;

    // 손가락으로 몸통을 누르면 그 방향으로 얼굴도 살짝 같이 밀리게 해서 얼굴이 몸에 붙어있는
    // 느낌을 준다(그렇지 않으면 얼굴만 눌림과 무관한 고정된 그림처럼 보여 밋밋해진다).
    const push = actor.softBody.getNetDisplacement();
    const pushX = Phaser.Math.Clamp(push.x * bsX * 1.6, -16, 16);
    const pushY = Phaser.Math.Clamp(push.y * bsY * 1.6, -16, 16);

    actor.body.setScale(bsX, bsY);
    actor.body.rotation = bodyRot;
    actor.body.y = bodyY;

    actor.face.setScale(bsX, bsY);
    actor.face.rotation = faceRot;
    actor.face.x = pushX;
    actor.face.y = faceY + pushY;

    actor.eyebrows.x = pushX;
    actor.eyebrows.y = faceY - 17 + pushY;
    actor.eyebrows.rotation = faceRot * 0.7;

    actor.shadow.setScale(shadowSX * (bsX / SPRITE_SCALE), shadowSY);
    actor.shadow.setAlpha(shadowA);

    actor.wearableLayer.setRotation(bodyRot);
    actor.wearableLayer.setScale(bsX / SPRITE_SCALE, bsY / SPRITE_SCALE);
    actor.wearableLayer.y = bodyY;
  }

  private syncActorVisuals(actor: MalkongActor) {
    const bodyKey = `malkong-${actor.data.breedId}`;
    if (this.textures.exists(bodyKey) && actor.body.texture.key !== bodyKey) {
      actor.softBody.setTexture(bodyKey);
    }
    this.renderWearables(actor.wearableLayer, actor.data.equippedWearables ?? {});
  }

  private renderWearables(layer: Phaser.GameObjects.Container, equipped: Partial<Record<string, WearableItemId>>) {
    layer.removeAll(true);
    const addGraphics = () => {
      const g = this.add.graphics();
      layer.add(g);
      return g;
    };

    const head = equipped.head;
    if (head === "crown") {
      const g = addGraphics();
      g.fillStyle(0xffd15c, 1);
      g.fillTriangle(-34, -72, -22, -42, -10, -72);
      g.fillTriangle(-12, -72, 0, -38, 12, -72);
      g.fillTriangle(10, -72, 22, -42, 34, -72);
      g.fillRoundedRect(-34, -50, 68, 16, 5);
      g.lineStyle(3, 0xa66b25, 0.85);
      g.strokeRoundedRect(-34, -50, 68, 16, 5);
    } else if (head === "baseball-cap") {
      const g = addGraphics();
      g.fillStyle(0x4f8fd6, 1);
      g.fillEllipse(-4, -50, 72, 38);
      g.fillStyle(0x2f65aa, 1);
      g.fillRoundedRect(12, -48, 44, 12, 7);
    } else if (head === "ribbon-wig") {
      const g = addGraphics();
      g.fillStyle(0x8b5a44, 1);
      g.fillEllipse(0, -44, 86, 44);
      g.fillStyle(0xff7aa8, 1);
      g.fillTriangle(-15, -76, -48, -56, -18, -46);
      g.fillTriangle(15, -76, 48, -56, 18, -46);
      g.fillCircle(0, -58, 12);
    } else if (head === "chef-hat") {
      const g = addGraphics();
      g.fillStyle(0xffffff, 1);
      g.fillCircle(-24, -58, 20);
      g.fillCircle(0, -66, 23);
      g.fillCircle(24, -58, 20);
      g.fillRoundedRect(-38, -52, 76, 22, 8);
      g.lineStyle(2, 0xd9c9b9, 0.8);
      g.strokeRoundedRect(-38, -52, 76, 22, 8);
    }

    const face = equipped.face;
    if (face === "round-glasses") {
      const g = addGraphics();
      g.lineStyle(5, 0x5b463d, 1);
      g.strokeCircle(-19, -18, 16);
      g.strokeCircle(19, -18, 16);
      g.lineBetween(-3, -18, 3, -18);
    } else if (face === "sleep-mask") {
      const g = addGraphics();
      g.fillStyle(0x6d5aa8, 0.95);
      g.fillRoundedRect(-38, -30, 76, 25, 12);
      g.lineStyle(3, 0xf7d6ff, 0.8);
      g.lineBetween(-46, -18, 46, -18);
    }

    const neck = equipped.neck;
    if (neck === "star-pin") {
      const g = addGraphics();
      g.fillStyle(0xffd34f, 1);
      g.fillCircle(28, 17, 12);
      g.fillStyle(0xfff2a0, 1);
      g.fillCircle(28, 17, 5);
    } else if (neck === "flower-collar") {
      const g = addGraphics();
      const colors = [0xff9eb5, 0xffcf66, 0xb8e986, 0xa8d8ff, 0xf3b6ff];
      for (let i = 0; i < 7; i++) {
        const angle = -Math.PI * 0.92 + i * 0.31;
        g.fillStyle(colors[i % colors.length], 1);
        g.fillCircle(Math.cos(angle) * 36, 20 + Math.sin(angle) * 10, 8);
      }
    }
  }

  private setExpression(actor: MalkongActor, expression: MalkongExpression) {
    const faceKey = `malkong-face-${expression}`;
    if (actor.face.texture.key !== faceKey) {
      actor.face.setTexture(faceKey);
    }
    this.drawEyebrows(actor.eyebrows, expression);
  }

  private drawEyebrows(g: Phaser.GameObjects.Graphics, expression: MalkongExpression) {
    g.clear();
    g.lineStyle(4.5, 0x3a2318, 1);
    // left eye center ≈ (-10, 0), right ≈ (10, 0) in Graphics local space
    // eyebrows drawn at y=0 (Graphics.y is positioned above eyes by applyMotion)
    const lx = -10, rx = 10, hw = 9;
    switch (expression) {
      case "neutral":
      case "relaxed":
        g.beginPath(); g.moveTo(lx - hw, 2); g.lineTo(lx + hw, 0); g.strokePath();
        g.beginPath(); g.moveTo(rx - hw, 0); g.lineTo(rx + hw, 2); g.strokePath();
        break;
      case "happy":
        g.beginPath(); g.moveTo(lx - hw, 2); g.lineTo(lx, -3); g.lineTo(lx + hw, 1); g.strokePath();
        g.beginPath(); g.moveTo(rx - hw, 1); g.lineTo(rx, -3); g.lineTo(rx + hw, 2); g.strokePath();
        break;
      case "delighted":
        g.lineStyle(5, 0x3a2318, 1);
        g.beginPath(); g.moveTo(lx - hw, 0); g.lineTo(lx, -6); g.lineTo(lx + hw, 0); g.strokePath();
        g.beginPath(); g.moveTo(rx - hw, 0); g.lineTo(rx, -6); g.lineTo(rx + hw, 0); g.strokePath();
        break;
      case "grumpy":
        g.lineStyle(5, 0x3a2318, 1);
        g.beginPath(); g.moveTo(lx - hw, -5); g.lineTo(lx + hw, 3); g.strokePath();
        g.beginPath(); g.moveTo(rx - hw, 3); g.lineTo(rx + hw, -5); g.strokePath();
        break;
      case "surprised":
        g.beginPath(); g.moveTo(lx - hw, -5); g.lineTo(lx, -9); g.lineTo(lx + hw, -5); g.strokePath();
        g.beginPath(); g.moveTo(rx - hw, -5); g.lineTo(rx, -9); g.lineTo(rx + hw, -5); g.strokePath();
        break;
      case "sleepy":
        g.beginPath(); g.moveTo(lx - hw, -2); g.lineTo(lx + hw, 5); g.strokePath();
        g.beginPath(); g.moveTo(rx - hw, 5); g.lineTo(rx + hw, -2); g.strokePath();
        break;
      case "expecting":
        g.beginPath(); g.moveTo(lx - hw, 2); g.lineTo(lx + hw, 0); g.strokePath();
        g.beginPath(); g.moveTo(rx - hw, -4); g.lineTo(rx, -8); g.lineTo(rx + hw, -4); g.strokePath();
        break;
      case "flustered":
        g.beginPath(); g.moveTo(lx - hw, 2); g.lineTo(lx - 3, -2); g.lineTo(lx + 3, 3); g.lineTo(lx + hw, 0); g.strokePath();
        g.beginPath(); g.moveTo(rx - hw, 0); g.lineTo(rx - 3, 3); g.lineTo(rx + 3, -2); g.lineTo(rx + hw, 2); g.strokePath();
        break;
      case "full":
        g.beginPath(); g.moveTo(lx - hw, 3); g.lineTo(lx + hw, 1); g.strokePath();
        g.beginPath(); g.moveTo(rx - hw, 1); g.lineTo(rx + hw, 3); g.strokePath();
        break;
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
    const name = this.playerName.trim();
    if (name && Math.random() < 0.12) {
      const calledName = this.getNicknameCall(name, actor);
      const calls = [calledName + "!", calledName + ", 여기 봐", calledName + ", 같이 있어줘", calledName + ", 오늘도 왔네"];
      return Phaser.Math.RND.pick(calls);
    }
    const lines = getBreedProfile(actor.data.breedId).lines;
    const pool = [...lines, ...(ambient[actor.data.personality] ?? [])];
    return Phaser.Math.RND.pick(pool);
  }

  private getNicknameCall(name: string, actor: MalkongActor) {
    const profile = MALKONG_WORLD_PROFILES.find((item) => item.breedId === actor.data.breedId);
    const mbti = profile?.mbti ?? "";
    const formalByPersonality = actor.data.personality === "shy" || actor.data.personality === "curious";
    const formalByMbti = mbti.includes("J") || mbti.startsWith("I");
    const playfulByPersonality = actor.data.personality === "cheerful" || actor.data.personality === "foodie";

    if ((formalByPersonality || formalByMbti) && Math.random() < 0.45) {
      return name + "님";
    }
    if (playfulByPersonality && Math.random() < 0.22) {
      return name + "쨩";
    }
    return this.getVocativeName(name);
  }

  private getVocativeName(name: string) {
    const last = name.at(-1);
    if (!last) return name;
    const code = last.charCodeAt(0);
    const hangulStart = 0xac00;
    const hangulEnd = 0xd7a3;
    if (code >= hangulStart && code <= hangulEnd) {
      const hasFinalConsonant = (code - hangulStart) % 28 !== 0;
      return name + (hasFinalConsonant ? "아" : "야");
    }
    return name + "야";
  }

  private onShowEvolution() {
    const actor = Array.from(this.actors.values())[0];
    if (!actor) return;
    const burst = this.add.graphics().setDepth(actor.container.depth + 20);
    burst.lineStyle(4, 0xffd36b, 0.9);
    burst.strokeCircle(actor.container.x, actor.container.y - 34, 34);
    burst.lineStyle(2, 0xffffff, 0.9);
    burst.strokeCircle(actor.container.x, actor.container.y - 34, 54);
    const label = this.add.text(actor.container.x, actor.container.y - 108, "변신!", {
      fontFamily: COZY_FONT,
      fontSize: "28px",
      color: "#8b4c39",
      fontStyle: "900",
      stroke: "#fff7df",
      strokeThickness: 6
    }).setOrigin(0.5).setResolution(TEXT_RESOLUTION).setDepth(actor.container.depth + 22);
    this.tweens.add({ targets: actor.container, scaleX: 1.18, scaleY: 1.18, yoyo: true, duration: 260, repeat: 2 });
    this.tweens.add({ targets: [burst, label], alpha: 0, y: "-=30", duration: 1100, ease: "Cubic.easeOut", onComplete: () => { burst.destroy(); label.destroy(); } });
    this.setActorState(actor, "hop", "delighted", this.time.now, 1600);
  }

  private createAreaBackground(areaId: HouseAreaId) {
    for (const item of this.backgroundObjects) {
      item.destroy();
    }
    this.backgroundObjects = [];

    if (areaId === "yard" || areaId === "garden") {
      this.createYard();
      if (areaId === "garden") this.addRoomPlaque("저택 정원", 0x6d8f62);
    } else if (areaId === "kitchen") {
      this.createKitchen();
    } else if (areaId === "bedroom") {
      this.createBedroom();
    } else if (areaId === "second-floor" || areaId === "third-floor") {
      this.createUpperFloor(areaId);
    } else if (areaId === "pool") {
      this.createPool();
    } else if (areaId === "atelier") {
      this.createAtelier();
    } else if (areaId === "ballroom") {
      this.createBallroom();
    } else {
      this.createCozyRoom();
      if (this.homeType === "studio") this.addRoomPlaque("원룸", 0xd08b7b);
      if (this.homeType === "mansion") this.addRoomPlaque("저택 거실", 0x9b7a52);
      if (this.homeType === "palace") this.addRoomPlaque("궁전 홀", 0xb58ad9);
    }
    this.createSoftRoomLighting();
    this.createEmotionWash();
  }

  private createSoftRoomLighting() {
    const light = this.add.graphics();
    light.fillStyle(0xffffff, 0.12);
    light.fillEllipse(125, 84, 310, 190);
    light.fillStyle(0x6d5149, 0.055);
    light.fillEllipse(WORLD_WIDTH / 2, WORLD_HEIGHT - 2, WORLD_WIDTH + 90, 118);
    this.backgroundObjects.push(light);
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

  private addRoomPlaque(label: string, color: number) {
    const text = this.add
      .text(WORLD_WIDTH / 2, 28, label, {
        fontFamily: COZY_FONT,
        fontSize: "20px",
        color: "#5d4037",
        fontStyle: "700",
        backgroundColor: "#fff8ea",
        padding: { x: 10, y: 5 }
      })
      .setOrigin(0.5, 0)
      .setResolution(TEXT_RESOLUTION);
    const dot = this.add.circle(WORLD_WIDTH / 2 - 56, 43, 5, color, 0.9);
    this.backgroundObjects.push(text, dot);
  }

  private createUpperFloor(areaId: HouseAreaId) {
    const g = this.add.graphics();
    this.backgroundObjects.push(g);
    g.fillStyle(areaId === "third-floor" ? 0xf8ecff : 0xf5efe4, 1);
    g.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    g.fillStyle(0xd7c2a8, 1);
    g.fillRoundedRect(28, 36, WORLD_WIDTH - 56, 154, 22);
    g.fillStyle(0xfffbef, 1);
    for (let x = 58; x <= 378; x += 160) {
      g.fillRoundedRect(x, 62, 104, 82, 12);
      g.lineStyle(3, 0xc7a985, 0.55);
      g.strokeRoundedRect(x, 62, 104, 82, 12);
      g.lineBetween(x + 52, 62, x + 52, 144);
      g.lineBetween(x, 103, x + 104, 103);
    }
    g.fillStyle(0xe9c49a, 1);
    g.fillRect(0, FLOOR_TOP, WORLD_WIDTH, WORLD_HEIGHT - FLOOR_TOP);
    g.fillStyle(0xd59d68, 0.26);
    for (let x = 24; x < WORLD_WIDTH; x += 54) g.fillRoundedRect(x, FLOOR_TOP + 18, 28, 170, 8);
    g.fillStyle(0x9d6b53, 0.22);
    g.fillRoundedRect(336, 198, 120, 72, 18);
    g.lineStyle(6, 0x9d6b53, 0.45);
    for (let i = 0; i < 5; i++) g.lineBetween(354 + i * 20, 210 + i * 8, 454 + i * 8, 270);
    this.addRoomPlaque(areaId === "third-floor" ? "궁전 3층" : "이층 라운지", areaId === "third-floor" ? 0xb58ad9 : 0xd49b6f);
  }

  private createPool() {
    const g = this.add.graphics();
    this.backgroundObjects.push(g);
    g.fillStyle(0xe9fbff, 1);
    g.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    g.fillStyle(0xbde0fe, 1);
    g.fillRoundedRect(24, 38, WORLD_WIDTH - 48, 148, 22);
    g.fillStyle(0x8ecae6, 1);
    g.fillRect(0, FLOOR_TOP, WORLD_WIDTH, WORLD_HEIGHT - FLOOR_TOP);
    g.fillStyle(0xffffff, 0.5);
    for (let y = FLOOR_TOP + 28; y < WORLD_HEIGHT; y += 54) {
      g.lineStyle(3, 0xffffff, 0.42);
      g.beginPath();
      for (let x = 0; x <= WORLD_WIDTH; x += 26) g.lineTo(x, y + Math.sin(x / 24) * 8);
      g.strokePath();
    }
    g.fillStyle(0xfff1c1, 1);
    g.fillRoundedRect(36, 202, 120, 34, 16);
    g.fillRoundedRect(364, 202, 120, 34, 16);
    this.addRoomPlaque("수영장", 0x4ea8de);
  }

  private createAtelier() {
    const g = this.add.graphics();
    this.backgroundObjects.push(g);
    g.fillStyle(0xfff8e8, 1);
    g.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    g.fillStyle(0xe8d6b8, 1);
    g.fillRoundedRect(24, 38, WORLD_WIDTH - 48, 148, 18);
    g.fillStyle(0xffffff, 1);
    g.fillRoundedRect(58, 58, 92, 104, 10);
    g.fillStyle(0xf4a261, 1);
    g.fillCircle(92, 88, 12);
    g.fillStyle(0x84a59d, 1);
    g.fillCircle(118, 122, 14);
    g.fillStyle(0xd8b384, 1);
    g.fillRect(0, FLOOR_TOP, WORLD_WIDTH, WORLD_HEIGHT - FLOOR_TOP);
    g.fillStyle(0x9b6f4e, 0.18);
    for (let x = 34; x < WORLD_WIDTH; x += 80) g.fillRoundedRect(x, 244, 44, 130, 8);
    this.addRoomPlaque("작업실", 0xc4865a);
  }

  private createBallroom() {
    const g = this.add.graphics();
    this.backgroundObjects.push(g);
    g.fillStyle(0xfaf1ff, 1);
    g.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    g.fillStyle(0xd7bde8, 1);
    g.fillRoundedRect(18, 30, WORLD_WIDTH - 36, 166, 26);
    g.fillStyle(0xfff7de, 1);
    for (let x = 78; x < WORLD_WIDTH; x += 122) {
      g.fillCircle(x, 82, 20);
      g.fillRoundedRect(x - 18, 96, 36, 64, 18);
    }
    g.fillStyle(0xf1d7a7, 1);
    g.fillRect(0, FLOOR_TOP, WORLD_WIDTH, WORLD_HEIGHT - FLOOR_TOP);
    g.lineStyle(2, 0xffffff, 0.35);
    for (let x = -80; x < WORLD_WIDTH; x += 58) g.lineBetween(x, FLOOR_TOP, x + 220, WORLD_HEIGHT);
    this.addRoomPlaque("궁전 무도회장", 0xb58ad9);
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

    const drawTable = () => {
      graphics.fillStyle(0x8f624a, 0.22);
      graphics.fillEllipse(0, 25, 106, 24);
      graphics.fillStyle(item.color, 1);
      graphics.fillRoundedRect(-50, -18, 100, 34, 8);
      graphics.fillStyle(item.accent, 1);
      graphics.fillRoundedRect(-38, -29, 76, 21, 7);
      graphics.fillStyle(0x8f624a, 1);
      graphics.fillRect(-36, 13, 9, 28);
      graphics.fillRect(27, 13, 9, 28);
    };

    if (decor.itemId === "round-rug" || decor.itemId === "floor-pillow") {
      graphics.fillStyle(item.color, 1);
      graphics.fillEllipse(0, 0, decor.itemId === "floor-pillow" ? 158 : 194, decor.itemId === "floor-pillow" ? 58 : 78);
      graphics.lineStyle(4, item.accent, 0.9);
      graphics.strokeEllipse(0, 0, decor.itemId === "floor-pillow" ? 128 : 156, decor.itemId === "floor-pillow" ? 36 : 48);
    } else if (decor.itemId === "bean-cushion" || decor.itemId === "window-cushion") {
      graphics.fillStyle(0x8f5262, 0.18);
      graphics.fillEllipse(0, 15, 120, 26);
      graphics.fillStyle(item.color, 1);
      graphics.fillRoundedRect(-62, -30, 124, 58, 22);
      graphics.fillStyle(item.accent, 1);
      graphics.fillRoundedRect(-42, -16, 84, 32, 16);
      if (decor.itemId === "window-cushion") {
        graphics.lineStyle(3, 0xffffff, 0.65);
        graphics.lineBetween(-38, -28, 38, -28);
      }
    } else if (decor.itemId === "leaf-plant") {
      graphics.fillStyle(item.accent, 1);
      graphics.fillRoundedRect(-16, 13, 32, 26, 6);
      graphics.fillStyle(item.color, 1);
      graphics.fillEllipse(-13, 0, 26, 44);
      graphics.fillEllipse(13, -10, 26, 52);
      graphics.fillEllipse(4, 7, 30, 38);
      graphics.lineStyle(2, 0xffffff, 0.38);
      graphics.lineBetween(0, -22, 0, 31);
    } else if (decor.itemId === "toy-basket") {
      graphics.fillStyle(0x8f624a, 0.18);
      graphics.fillEllipse(0, 22, 88, 22);
      graphics.fillStyle(item.color, 1);
      graphics.fillRoundedRect(-42, -6, 84, 44, 12);
      graphics.fillStyle(item.accent, 1);
      graphics.fillCircle(-20, -16, 13);
      graphics.fillCircle(10, -18, 11);
      graphics.fillCircle(28, -8, 9);
    } else if (decor.itemId === "blanket-nest" || decor.itemId === "cat-tunnel") {
      graphics.fillStyle(item.color, 1);
      graphics.fillEllipse(0, 8, 116, 54);
      graphics.fillStyle(item.accent, 0.95);
      graphics.fillEllipse(0, 8, 72, 32);
      graphics.fillStyle(0x5d4037, 0.18);
      graphics.fillEllipse(0, 11, 42, 20);
    } else if (decor.itemId === "snack-tray") {
      graphics.fillStyle(item.color, 1);
      graphics.fillRoundedRect(-44, -8, 88, 28, 12);
      graphics.fillStyle(item.accent, 1);
      graphics.fillCircle(-20, -10, 10);
      graphics.fillCircle(6, -12, 9);
      graphics.fillCircle(25, -7, 8);
    } else if (decor.itemId === "book-stack") {
      for (let i = 0; i < 4; i++) {
        graphics.fillStyle(i % 2 ? item.accent : item.color, 1);
        graphics.fillRoundedRect(-38 + i * 4, 18 - i * 13, 78, 12, 4);
      }
    } else if (decor.itemId === "mini-lamp") {
      graphics.fillStyle(item.accent, 1);
      graphics.fillRoundedRect(-8, -2, 16, 40, 5);
      graphics.fillStyle(item.color, 1);
      graphics.fillTriangle(-32, -4, 32, -4, 18, -40);
      graphics.fillTriangle(-32, -4, 32, -4, -18, -40);
      graphics.fillStyle(0xfff8cc, 0.28);
      graphics.fillEllipse(0, -8, 92, 72);
    } else {
      drawTable();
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
    const requestedTextureKey = `malkong-${malkong.breedId}`;
    const textureKey = this.textures.exists(requestedTextureKey) ? requestedTextureKey : "malkong-fallback";
    const initialExpression = malkong.currentExpression ?? "neutral";
    const requestedFaceKey = `malkong-face-${initialExpression}`;
    const faceKey = this.textures.exists(requestedFaceKey) ? requestedFaceKey : "malkong-face-fallback";

    const x = (malkong.x / 100) * WORLD_WIDTH;
    const y = FLOOR_TOP + ((malkong.y / 100) * (WORLD_HEIGHT - FLOOR_TOP));
    const shadow = this.add.ellipse(0, 33, 58, 15, 0x70564f, 0.16);
    const softBody = new MalangSoftBodyMesh(this, textureKey, DEFAULT_MALANG_PROFILE);
    const body = softBody.gameObject.setScale(SPRITE_SCALE);
    const face = this.add.image(0, -3, faceKey).setScale(SPRITE_SCALE).setOrigin(0.5, 0.64);
    const wearableLayer = this.add.container(0, 0);
    this.renderWearables(wearableLayer, malkong.equippedWearables ?? {});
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
    const eyebrows = this.add.graphics();
    const bubble = this.add.container(0, -64, [bubbleBg, bubbleText]).setVisible(false).setAlpha(0);
    const container = this.add.container(x, y, [shadow, body, face, eyebrows, wearableLayer, bubble]);

    container.setSize(96, 104);
    container.setInteractive({ draggable: true, useHandCursor: true });
    this.input.setDraggable(container);

    const actor: MalkongActor = {
      data: malkong,
      container,
      body,
      softBody,
      pokeWorldX: x,
      pokeWorldY: y,
      face,
      eyebrows,
      wearableLayer,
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
      bubbleUntil: 0,
      squash: 1,
      squashVel: 0,
      wobble: 0,
      wobbleVel: 0,
      faceOffY: 0,
      faceOffVelY: 0,
      dragVelX: 0,
      dragVelY: 0,
      lastDragX: x,
      lastDragY: y,
      lastDragTime: this.time.now,
      lastHopSquash: -1000
    };

    this.drawEyebrows(eyebrows, initialExpression);

    container.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      actor.isDragging = true;
      actor.bubble.setVisible(false);
      actor.bubble.setAlpha(0);
      actor.bubbleUntil = 0;
      actor.anchorX = container.x;
      actor.anchorY = container.y;
      actor.targetX = container.x;
      actor.targetY = container.y;
      actor.didDrag = false;
      actor.dragVelX = 0;
      actor.dragVelY = 0;
      actor.lastDragX = container.x;
      actor.lastDragY = container.y;
      actor.lastDragTime = this.time.now;
      actor.pokeWorldX = pointer.worldX;
      actor.pokeWorldY = pointer.worldY;
      this.setActorState(actor, "pickedUp", "surprised", this.time.now, 500);
      platformBridge.haptic?.("light");
    });

    container.on("drag", (pointer: Phaser.Input.Pointer, dragX: number, dragY: number) => {
      actor.pokeWorldX = pointer.worldX;
      actor.pokeWorldY = pointer.worldY;
      const now = this.time.now;
      const dragDt = Math.min((now - actor.lastDragTime) / 1000, 0.06);

      if (dragDt > 0.004) {
        const rawVX = (dragX - actor.lastDragX) / dragDt;
        const rawVY = (dragY - actor.lastDragY) / dragDt;
        const prevVX = actor.dragVelX;
        actor.dragVelX = actor.dragVelX * 0.72 + rawVX * 0.28;
        actor.dragVelY = actor.dragVelY * 0.72 + rawVY * 0.28;
        // wobble from lateral acceleration
        const accelX = actor.dragVelX - prevVX;
        actor.wobbleVel += Phaser.Math.Clamp(accelX * 0.005, -0.6, 0.6);
      }

      actor.lastDragX = dragX;
      actor.lastDragY = dragY;
      actor.lastDragTime = now;

      actor.anchorX = Phaser.Math.Clamp(dragX, 38, WORLD_WIDTH - 38);
      actor.anchorY = Phaser.Math.Clamp(dragY, FLOOR_TOP + 34, WORLD_HEIGHT - 38);
      actor.didDrag = true;
      container.x += (actor.anchorX - container.x) * 0.34;
      container.y += (actor.anchorY - container.y) * 0.34;
    });

    container.on("dragend", () => {
      actor.isDragging = false;
      actor.targetX = actor.anchorX;
      actor.targetY = actor.anchorY;

      // impact physics from drag velocity
      const impactSpeed = Math.hypot(actor.dragVelX, actor.dragVelY);
      actor.squashVel -= Phaser.Math.Clamp(0.48 + impactSpeed * 0.0025, 0.48, 1.8);
      actor.wobbleVel += Phaser.Math.Clamp(actor.dragVelX * 0.006, -1.4, 1.4);
      actor.faceOffVelY += Phaser.Math.Clamp(Math.abs(actor.dragVelY) * 0.055, 0, 12);
      actor.softBody.applyFloorPulse(Phaser.Math.Clamp(0.6 + impactSpeed * 0.002, 0.6, 2.2));
      actor.dragVelX = 0;
      actor.dragVelY = 0;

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

  private createFallbackTextures() {
    if (!this.textures.exists("malkong-fallback")) {
      const graphics = this.add.graphics({ x: 0, y: 0 });
      graphics.fillStyle(0xf5ddcf, 1);
      graphics.lineStyle(12, 0x76584f, 1);
      graphics.fillEllipse(256, 285, 350, 315);
      graphics.strokeEllipse(256, 285, 350, 315);
      graphics.generateTexture("malkong-fallback", 512, 512);
      graphics.destroy();
    }
    if (!this.textures.exists("malkong-face-fallback")) {
      const canvas = this.textures.createCanvas("malkong-face-fallback", 2, 2);
      canvas?.refresh();
    }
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

}
