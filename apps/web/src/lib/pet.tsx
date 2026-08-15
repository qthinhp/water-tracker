// Who lives in your bottle. Loaded once per session, cached in localStorage so
// the right pet is on screen instantly on the next visit (and offline).

import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { DEFAULT_PET, Pet, Species } from "../art/Pet";
import { supabase } from "./supabase";

const CACHE_KEY = "pet-v1";

function cached(): Pet {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) return { ...DEFAULT_PET, ...JSON.parse(raw) };
  } catch { /* fall through to default */ }
  return DEFAULT_PET;
}

type Ctx = { pet: Pet; savePet: (p: Pet) => Promise<string | null>; reload: () => void };

const PetContext = createContext<Ctx>({
  pet: DEFAULT_PET,
  savePet: async () => null,
  reload: () => {},
});

export function usePet(): Ctx {
  return useContext(PetContext);
}

export function PetProvider({ children }: { children: ReactNode }) {
  const [pet, setPet] = useState<Pet>(cached);

  const reload = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data } = await supabase
      .from("profiles")
      .select("pet_species, pet_color, pet_name")
      .eq("id", user.id)
      .maybeSingle();
    if (data) {
      const next: Pet = {
        species: (data.pet_species as Species) ?? DEFAULT_PET.species,
        color: (data.pet_color as string) ?? DEFAULT_PET.color,
        name: (data.pet_name as string) ?? DEFAULT_PET.name,
      };
      setPet(next);
      localStorage.setItem(CACHE_KEY, JSON.stringify(next));
    }
  }, []);

  useEffect(() => { void reload(); }, [reload]);

  const savePet = useCallback(async (next: Pet): Promise<string | null> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return "Please sign in first.";
    const clean: Pet = { ...next, name: next.name.trim().slice(0, 24) || DEFAULT_PET.name };
    const { error } = await supabase
      .from("profiles")
      .update({ pet_species: clean.species, pet_color: clean.color, pet_name: clean.name })
      .eq("id", user.id);
    if (error) return error.message;
    setPet(clean);
    localStorage.setItem(CACHE_KEY, JSON.stringify(clean));
    return null;
  }, []);

  return <PetContext.Provider value={{ pet, savePet, reload }}>{children}</PetContext.Provider>;
}
