/**
 * Índice, contador y puntitos del carrusel de la tarjeta.
 * Sin DOM: el script de la tarjeta solo pinta lo que sale de acá.
 */

export function showsIndicators(count: number): boolean {
  return count > 1
}

export function clampPhotoIndex(count: number, index: number): number {
  if (count <= 0) return 0
  const next = Math.trunc(index)
  if (!Number.isFinite(next) || next < 0) return 0
  if (next >= count) return count - 1
  return next
}

/** "2/4". Con una foto o ninguna no hay contador. */
export function photoCounter(count: number, index: number): string | null {
  if (!showsIndicators(count)) return null
  return `${clampPhotoIndex(count, index) + 1}/${count}`
}

/** "Foto 2 de 4". Sin fotos no hay etiqueta. */
export function photoLabel(count: number, index: number): string | null {
  if (count <= 0) return null
  return `Foto ${clampPhotoIndex(count, index) + 1} de ${count}`
}

/** Un paso. En los extremos se queda: no da la vuelta. */
export function stepPhotoIndex(count: number, index: number, delta: number): number {
  return clampPhotoIndex(count, clampPhotoIndex(count, index) + Math.trunc(delta))
}

/**
 * Un arrastre horizontal no abre la ficha. Un toque, o un gesto vertical, sí.
 * `null` es toque. `0` es un arrastre corto: no cambia de foto y no abre.
 */
export function swipeStep(dx: number, dy: number, threshold = 24): -1 | 0 | 1 | null {
  if (Math.abs(dx) < 8 || Math.abs(dx) <= Math.abs(dy)) return null
  if (dx <= -threshold) return 1
  if (dx >= threshold) return -1
  return 0
}
