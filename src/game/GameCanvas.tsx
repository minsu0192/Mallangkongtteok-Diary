import { useEffect, useRef } from "react";
import Phaser from "phaser";
import { MalkongScene } from "./MalkongScene";
import type { EmotionTag, HomeType, HouseAreaId, Malkong, PlacedDecor } from "../types";

interface TreatEffect {
  id: string;
  icon: string;
  malkongX: number;
  malkongY: number;
}

interface GameCanvasProps {
  homeType: HomeType;
  playerName: string;
  currentArea: HouseAreaId;
  unlockedAreas: HouseAreaId[];
  emotion?: EmotionTag;
  malkongs: Malkong[];
  placedDecor: PlacedDecor[];
  mode: "care" | "decorate" | "collection";
  treatEffect?: TreatEffect | null;
  evolutionEffectId?: string;
  onPlacementChange: (id: string, x: number, y: number) => void;
  onDecorPlacementChange: (id: string, x: number, y: number) => void;
  onMalkongInteract: (id: string) => void;
}

export function GameCanvas({
  homeType,
  playerName,
  currentArea,
  unlockedAreas,
  emotion,
  malkongs,
  placedDecor,
  mode,
  treatEffect,
  evolutionEffectId,
  onPlacementChange,
  onDecorPlacementChange,
  onMalkongInteract
}: GameCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);

  useEffect(() => {
    if (!hostRef.current) {
      return;
    }

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: hostRef.current,
      width: 520,
      height: 720,
      backgroundColor: "#fff1df",
      pixelArt: false,
      antialias: true,
      antialiasGL: true,
      roundPixels: false,
      transparent: false,
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH
      },
      scene: [],
      input: {
        activePointers: 2
      },
      callbacks: {
        postBoot: (createdGame) => {
          createdGame.scene.add("malkong-room", MalkongScene, true, {
            malkongs,
            placedDecor,
            homeType,
            playerName,
            currentArea,
            unlockedAreas,
            emotion,
            mode,
            onPlacementChange,
            onDecorPlacementChange,
            onMalkongInteract
          });
        }
      }
    });

    gameRef.current = game;

    return () => {
      game.destroy(true);
      gameRef.current = null;
    };
  }, []);

  useEffect(() => {
    gameRef.current?.events.emit("sync-room", {
      malkongs,
      placedDecor,
      homeType,
      playerName,
      currentArea,
      unlockedAreas,
      emotion,
      mode,
      onPlacementChange,
      onDecorPlacementChange,
      onMalkongInteract
    });
  }, [homeType, playerName, currentArea, unlockedAreas, emotion, malkongs, placedDecor, mode, onPlacementChange, onDecorPlacementChange, onMalkongInteract]);

  useEffect(() => {
    if (treatEffect) {
      gameRef.current?.events.emit("show-treat", treatEffect);
    }
  }, [treatEffect]);

  useEffect(() => {
    if (evolutionEffectId) {
      gameRef.current?.events.emit("show-evolution", { id: evolutionEffectId });
    }
  }, [evolutionEffectId]);

  return <div ref={hostRef} className="game-canvas" aria-label="말랑이 방" />;
}
