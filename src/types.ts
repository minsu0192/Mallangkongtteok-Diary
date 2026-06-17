export type MalkongSpecies =
  | "cat-cream"
  | "cat-black"
  | "dog-brown"
  | "dog-cream"
  | "rabbit-pink"
  | "rabbit-white"
  | "penguin-blue"
  | "penguin-snow";

export interface DiaryEntry {
  id: string;
  date: string;
  text: string;
  createdAt: string;
}

export interface Malkong {
  id: string;
  species: MalkongSpecies;
  name: string;
  bornFromDate: string;
  x: number;
  y: number;
}

export interface GameState {
  diaryEntries: DiaryEntry[];
  ownedMalkong: Malkong[];
}
