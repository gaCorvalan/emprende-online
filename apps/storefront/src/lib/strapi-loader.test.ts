import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { absoluteMediaUrl, withAbsoluteImageUrls } from './strapi-loader.ts'

const CMS = 'http://127.0.0.1:1337'

function foto(name: string, url: string) {
  return {
    name,
    url,
    formats: {
      small: { url: `/uploads/small_${name}` },
      thumbnail: { url: `https://cdn.example/${name}` },
    },
  }
}

describe('fotos del producto', () => {
  it('deja la lista completa, en orden, con las rutas del CMS', () => {
    const entry = withAbsoluteImageUrls({
      image: [
        foto('a.png', '/uploads/a.png'),
        foto('b.png', '/uploads/b.png'),
        foto('c.png', 'https://cdn.example/c.png'),
      ],
    }, CMS)

    assert.equal(Array.isArray(entry.image), true)
    const images = entry.image as Array<{ name: string, url: string, formats: { small: { url: string }, thumbnail: { url: string } } }>
    assert.deepEqual(images.map((image) => image.name), ['a.png', 'b.png', 'c.png'])
    assert.equal(images[0].url, 'http://127.0.0.1:1337/uploads/a.png')
    assert.equal(images[1].formats.small.url, 'http://127.0.0.1:1337/uploads/small_b.png')
    assert.equal(images[2].url, 'https://cdn.example/c.png')
    assert.equal(images[0].formats.thumbnail.url, 'https://cdn.example/a.png')
  })

  it('una lista vacía sigue vacía', () => {
    const entry = withAbsoluteImageUrls({ image: [] }, CMS)
    assert.deepEqual(entry.image, [])
  })

  it('un objeto suelto, como la foto de una categoría, no se convierte en lista', () => {
    const entry = withAbsoluteImageUrls({
      image: foto('cat.png', '/uploads/cat.png'),
    }, CMS)
    assert.equal(Array.isArray(entry.image), false)
    const image = entry.image as { url: string }
    assert.equal(image.url, absoluteMediaUrl('/uploads/cat.png', CMS))
  })

  it('null queda en null y una entrada sin image no se toca', () => {
    assert.equal(withAbsoluteImageUrls({ image: null }, CMS).image, null)
    assert.deepEqual(withAbsoluteImageUrls({ nombre: 'Mini Gonzi' }, CMS), { nombre: 'Mini Gonzi' })
  })
})
