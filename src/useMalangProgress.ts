import { useCallback, useEffect, useRef, useState } from "react";
import type { MalangSpeciesId } from "./malangSpecies";
import {
  AFFECTION_TIER_MAX,
  applyAffectionTick,
  getActiveRental,
  getCurrentUnlockTarget,
  loadAffection,
  loadOwnedSpecies,
  saveAffection,
  saveOwnedSpecies,
  startRental,
  type AffectionState,
  type RentalState
} from "./malangProgress";

export function useMalangProgress() {
  const [ownedSpecies, setOwnedSpecies] = useState<MalangSpeciesId[]>(() => loadOwnedSpecies());
  const [affection, setAffection] = useState<AffectionState>(() => loadAffection());
  const [rental, setRental] = useState<RentalState>(() => getActiveRental());
  const [justUnlocked, setJustUnlocked] = useState<MalangSpeciesId | null>(null);

  const ownedRef = useRef(ownedSpecies);
  useEffect(() => {
    ownedRef.current = ownedSpecies;
  }, [ownedSpecies]);

  const registerAffectionTick = useCallback((deltaMs: number) => {
    setAffection((prevAffection) => {
      const { affection: nextAffection, unlocked } = applyAffectionTick(ownedRef.current, prevAffection, deltaMs);
      saveAffection(nextAffection);
      if (unlocked) {
        setOwnedSpecies((prevOwned) => {
          const next = [...prevOwned, unlocked];
          saveOwnedSpecies(next);
          return next;
        });
        setJustUnlocked(unlocked);
      }
      return nextAffection;
    });
  }, []);

  const refreshRental = useCallback(() => {
    setRental(getActiveRental());
  }, []);

  const grantRental = useCallback((speciesId: MalangSpeciesId) => {
    setRental(startRental(speciesId));
  }, []);

  const dismissUnlockAnnouncement = useCallback(() => {
    setJustUnlocked(null);
  }, []);

  const nextUnlockTarget = getCurrentUnlockTarget(ownedSpecies);
  const affectionPercent = Math.round((affection.progress / AFFECTION_TIER_MAX) * 100);

  return {
    ownedSpecies,
    affection,
    rental,
    justUnlocked,
    nextUnlockTarget,
    affectionPercent,
    registerAffectionTick,
    refreshRental,
    grantRental,
    dismissUnlockAnnouncement
  };
}
