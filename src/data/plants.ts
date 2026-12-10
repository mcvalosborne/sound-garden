/**
 * Loads every plant file in src/data/plants/ at build time.
 * Adding a plant is adding a JSON file: nothing here changes.
 * Plants are ordered by file name.
 */
import type { Plant } from './types.ts';

const modules = import.meta.glob<Plant>('./plants/*.json', { eager: true, import: 'default' });

export const plants: Plant[] = Object.keys(modules)
  .sort()
  .map((path) => modules[path]);

export function findPlant(id: string): Plant | undefined {
  return plants.find((p) => p.id === id);
}
