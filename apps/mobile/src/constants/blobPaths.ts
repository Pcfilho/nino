// Formas de blob orgânico (Aconchego v2, §6c do direction-aconchego-v2.md) — normalizadas a
// viewBox="0 0 100 100". Critério mecânico: razão raio máx/mín do contorno ≥ 1.25 (círculo é
// 1.00), medida do CENTROIDE DE ÁREA da forma (não do centro do viewBox — extrínseco e
// gamificável). Escala SEMPRE uniforme (width === height no <Svg>) — redimensionar
// não-uniformemente achata a curvatura e derruba a razão.
export const BLOB_PATHS = {
  /** EmptyState, tint pêssego — razão 1.33 (centroide). REDESENHADO 2026-07-21: o original dava
   * 1.31 pelo centro do viewBox mas só 1.223 pelo centroide — reprovava a régua declarada sendo
   * o tint default (`tint = 'peach'`). Cintura superior-direita puxada ~10% pra dentro por
   * homotetia da tripla controle–âncora–controle (preserva colinearidade, sem quina nova) e sem
   * tocar a tangente do topo (onde o mascote rompe a borda). */
  a: 'M 50 4 C 61.26 4.17, 73.90 22.49, 79.61 32.69 C 85.33 42.88, 93.59 63, 88.11 72 C 82.62 81, 62.41 85.17, 50 85 C 37.59 84.83, 19.4 80.17, 13.63 71 C 7.85 61.83, 9.3 41.17, 15.36 30 C 21.42 18.83, 38.74 3.83, 50 4 Z',
  /** EmptyState, tint menta — razão 1.28 (centroide) */
  b: 'M 50 10 C 62.99 9.67, 85.51 16.83, 90.7 26.5 C 95.9 36.17, 87.96 56.58, 81.18 68 C 74.39 79.42, 60.68 94.83, 50 95 C 39.32 95.17, 23.3 80.08, 17.09 69 C 10.88 57.92, 7.28 38.33, 12.76 28.5 C 18.25 18.67, 37.01 10.33, 50 10 Z',
  /** Onboarding, sálvia topo-esquerda — razão 1.33 (centroide) */
  c: 'M 50 2 C 60.03 2.52, 70.83 17.89, 78.15 27.55 C 85.46 37.22, 95.74 50.42, 93.87 60.01 C 92 69.61, 76.69 81.7, 66.92 85.14 C 57.15 88.57, 45.22 84.86, 35.25 80.63 C 25.28 76.41, 9.99 69.16, 7.1 59.79 C 4.22 50.42, 10.8 34.07, 17.94 24.44 C 25.09 14.81, 39.97 1.48, 50 2 Z',
  /** Onboarding, menta baixo-direita — razão 1.40 (centroide) */
  d: 'M 50 13 C 61.69 12.25, 84.06 18.5, 88.97 27.5 C 93.88 36.5, 85.94 55.42, 79.44 67 C 72.95 78.58, 60.68 96.5, 50 97 C 39.32 97.5, 20.56 80.83, 15.36 70 C 10.16 59.17, 13.05 41.5, 18.82 32 C 24.6 22.5, 38.31 13.75, 50 13 Z',
} as const;
