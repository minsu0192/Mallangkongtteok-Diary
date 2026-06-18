import { useEffect, useRef } from "react";
import Phaser from "phaser";
import { MalkongScene } from "./MalkongScene";
import type { Malkong, PlacedDecor } from "../types";

interface GameCanvasProps {
  malkongs: Malkong[];
  placedDecor: PlacedDecor[];
  mode: "care" | "decorate" | "collection";
  onPlacementChange: (id: string, x: number, y: number) => void;
  onDecorPlacementChange: (id: string, x: number, y: number) => void;
  onMalkongInteract: (id: string) => void;
}

export function GameCanvas({
  malkongs,
  placedDecor,
  mode,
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
      width: 390,
      height: 640,
      backgroundColor: "#f8dccd",
      pixelArt: true,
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
      mode,
      onPlacementChange,
      onDecorPlacementChange,
      onMalkongInteract
    });
  }, [malkongs, placedDecor, mode, onPlacementChange, onDecorPlacementChange, onMalkongInteract]);

  return <div ref={hostRef} className="game-canvas" aria-label="말콩이 방" />;
}
