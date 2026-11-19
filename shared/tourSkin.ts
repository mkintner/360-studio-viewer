export const skinAccents = ['gold', 'blue', 'teal', 'rose'] as const;
export const skinTypefaces = ['system', 'serif', 'monospace'] as const;

export interface TourSkin {
  accent?: typeof skinAccents[number];
  typeface?: typeof skinTypefaces[number];
  logoAssetId?: string;
}
