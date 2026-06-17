import { useEffect, useRef } from "react";
import Phaser from "phaser";
import { MalkongScene } from "./MalkongScene";
import type { Malkong } from "../types";

interface GameCanvasProps {
  malkongs: Malkong[];
  onPlacementChange: (id: string, x: number, y: number) => void;
}

export function GameCanvas({ malkongs, onPlacementChange }: GameCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);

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
            onPlacementChange
          });
        }
      }
    });

    return () => {
      game.destroy(true);
    };
  }, [malkongs, onPlacementChange]);

  return <div ref={hostRef} className="game-canvas" aria-label="말콩이 방" />;
}
