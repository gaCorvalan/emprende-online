import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  clampPhotoIndex,
  photoCounter,
  photoLabel,
  showsIndicators,
  stepPhotoIndex,
  swipeStep,
} from './carrusel.ts'

describe('carrusel de la tarjeta', () => {
  it('el contador es 1/4 y la etiqueta es Foto 1 de 4', () => {
    assert.equal(photoCounter(4, 0), '1/4')
    assert.equal(photoLabel(4, 0), 'Foto 1 de 4')
  })

  it('un paso deja el índice, el contador y la etiqueta en la foto 2', () => {
    const index = stepPhotoIndex(4, 0, 1)
    assert.equal(index, 1)
    assert.equal(photoCounter(4, index), '2/4')
    assert.equal(photoLabel(4, index), 'Foto 2 de 4')
  })

  it('no pasa de la última ni vuelve antes de la primera', () => {
    assert.equal(stepPhotoIndex(4, 3, 1), 3)
    assert.equal(stepPhotoIndex(4, 0, -1), 0)
    assert.equal(photoCounter(4, 99), '4/4')
    assert.equal(clampPhotoIndex(4, -2), 0)
  })

  it('con una foto o ninguna no hay puntitos ni contador', () => {
    assert.equal(showsIndicators(0), false)
    assert.equal(showsIndicators(1), false)
    assert.equal(showsIndicators(2), true)
    assert.equal(photoCounter(1, 0), null)
    assert.equal(photoCounter(0, 0), null)
    assert.equal(photoLabel(1, 0), 'Foto 1 de 1')
    assert.equal(photoLabel(0, 0), null)
  })

  it('un arrastre horizontal no es un toque, y uno corto no cambia de foto', () => {
    assert.equal(swipeStep(-40, 4), 1)
    assert.equal(swipeStep(40, 2), -1)
    assert.equal(swipeStep(-10, 2), 0)
    assert.equal(swipeStep(3, 1), null)
    assert.equal(swipeStep(20, 40), null)
  })
})
