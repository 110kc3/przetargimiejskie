import { readFileSync } from 'node:fs';

const REMOVED_TEXT = 'Ten adres został poprawiony lub usunięty z danych.';

export function loadBaselinePaths(filePath) {
  return readFileSync(filePath, 'utf8').split('\n').map((line) => line.trim()).filter(Boolean);
}

export const cityOfPath = (path) => path.split('/')[1];

export function baselineCityIds(baselinePaths, cityIds) {
  const knownIds = new Set(cityIds);
  return new Set(baselinePaths.map(cityOfPath).filter((id) => knownIds.has(id)));
}

export function planReplacements({ baselinePaths, movedPaths, hasPage, cityLabels }) {
  const requiredPaths = new Set([...baselinePaths, ...movedPaths.keys()]);
  return [...requiredPaths].filter((path) => !hasPage(path)).map((path) => {
    const movedTo = movedPaths.get(path);
    if (movedTo) return { path, targetPath: movedTo.path, targetLabel: movedTo.label, isMoved: true };
    const cityId = cityOfPath(path);
    const cityPath = `/${cityId}/`;
    if (path !== cityPath && hasPage(cityPath)) {
      return { path, targetPath: cityPath, targetLabel: `Przetargi: ${cityLabels.get(cityId)}`, isMoved: false };
    }
    return { path, targetPath: '/miasta/', targetLabel: 'Lista miast', isMoved: false };
  });
}

export const replacementText = ({ isMoved }) => (isMoved ? 'Ten adres został poprawiony. Zobacz aktualną stronę:' : REMOVED_TEXT);
