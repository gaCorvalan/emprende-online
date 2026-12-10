/**
 * Arrastre de las fotos de la tarjeta. Un toque sigue yendo a la ficha.
 * El índice y el texto salen de `carrusel.ts`.
 */

import {
  clampPhotoIndex,
  photoCounter,
  photoLabel,
  stepPhotoIndex,
  swipeStep,
} from '../lib/carrusel.ts'

const DRAG_THRESHOLD = 24

interface Drag {
  pointerId: number
  startX: number
  startY: number
  dx: number
  dy: number
  index: number
  horizontal: boolean
  carousel: HTMLElement
  track: HTMLElement
}

let drag: Drag | null = null
let swallowClick = false
let started = false

function paint(carousel: HTMLElement, index: number, animate: boolean): void {
  const total = Number(carousel.dataset.total || '0')
  const safe = clampPhotoIndex(total, index)
  carousel.dataset.indice = String(safe)
  const label = photoLabel(total, safe)
  if (label) carousel.setAttribute('aria-label', label)

  const track = carousel.querySelector<HTMLElement>('[data-pista]')
  if (track) {
    track.style.transition = animate ? '' : 'none'
    track.style.transform = `translate3d(${-safe * 100}%, 0, 0)`
  }

  const counter = carousel.querySelector<HTMLElement>('[data-contador]')
  if (counter) counter.textContent = photoCounter(total, safe) ?? ''

  carousel.querySelectorAll<HTMLElement>('[data-punto]').forEach((dot, dotIndex) => {
    const on = dotIndex === safe
    dot.classList.toggle('h-[6px]', on)
    dot.classList.toggle('w-[14px]', on)
    dot.classList.toggle('bg-texto', on)
    dot.classList.toggle('size-[6px]', !on)
    dot.classList.toggle('bg-black/30', !on)
  })
}

function onDown(event: PointerEvent): void {
  if (event.button !== 0 || drag) return
  const target = event.target
  if (!(target instanceof Element)) return
  const carousel = target.closest<HTMLElement>('[data-carrusel]')
  if (!carousel) return
  const total = Number(carousel.dataset.total || '0')
  if (total <= 1) return
  const track = carousel.querySelector<HTMLElement>('[data-pista]')
  if (!track) return

  drag = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    dx: 0,
    dy: 0,
    index: Number(carousel.dataset.indice || '0'),
    horizontal: false,
    carousel,
    track,
  }
}

function onMove(event: PointerEvent): void {
  if (!drag || event.pointerId !== drag.pointerId) return
  drag.dx = event.clientX - drag.startX
  drag.dy = event.clientY - drag.startY
  if (!drag.horizontal) {
    if (Math.abs(drag.dx) < 8 && Math.abs(drag.dy) < 8) return
    if (Math.abs(drag.dy) >= Math.abs(drag.dx)) {
      drag = null
      return
    }
    drag.horizontal = true
  }
  event.preventDefault()
  drag.track.style.transition = 'none'
  drag.track.style.transform = `translate3d(calc(${-drag.index * 100}% + ${drag.dx}px), 0, 0)`
}

function onUp(event: PointerEvent): void {
  if (!drag || event.pointerId !== drag.pointerId) return
  const current = drag
  drag = null
  if (!current.horizontal) return
  swallowClick = true
  window.setTimeout(() => {
    swallowClick = false
  }, 400)
  const step = swipeStep(current.dx, current.dy, DRAG_THRESHOLD)
  const next = stepPhotoIndex(Number(current.carousel.dataset.total || '0'), current.index, step ?? 0)
  paint(current.carousel, next, true)
}

function onClick(event: MouseEvent): void {
  if (!swallowClick) return
  swallowClick = false
  const target = event.target
  if (!(target instanceof Element) || !target.closest('[data-carrusel]')) return
  event.preventDefault()
  event.stopPropagation()
}

export function initCarruselTarjeta(): void {
  if (started || typeof document === 'undefined') return
  started = true
  document.addEventListener('pointerdown', onDown)
  document.addEventListener('pointermove', onMove, { passive: false })
  document.addEventListener('pointerup', onUp)
  document.addEventListener('pointercancel', onUp)
  document.addEventListener('click', onClick, true)
}
