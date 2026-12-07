#!/usr/bin/env node
/**
 * Capturas headless de la preview: catálogo, panel de filtros y una ficha.
 * Cierra Chrome aunque la página falle. Lo llama scripts/verify.sh.
 */

import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync, readFileSync, unlinkSync, existsSync, rmSync } from 'node:fs'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const WIDTH = 390
const HEIGHT = 844

const args = process.argv.slice(2)

function flag(name) {
  const index = args.indexOf(name)
  if (index === -1 || args[index + 1] == null) {
    console.error(`falta ${name}`)
    process.exit(1)
  }
  return args[index + 1]
}

const base = flag('--base').replace(/\/$/, '')
const outDir = path.resolve(flag('--out'))
const pidFile = path.join(outDir, 'chrome.pid')

function chromeBin() {
  const candidates = [
    process.env.CHROME_PATH,
    'google-chrome',
    'google-chrome-stable',
    'chromium',
    'chromium-browser',
  ].filter(Boolean)
  for (const candidate of candidates) {
    if (candidate.includes('/') && existsSync(candidate)) return candidate
    try {
      const found = execFileSync('bash', ['-lc', `command -v ${candidate}`], {
        encoding: 'utf8',
      }).trim()
      if (found) return found
    } catch {
      // siguiente candidato
    }
  }
  throw new Error('No hay Chrome ni Chromium en el PATH. Definí CHROME_PATH.')
}

function killGroup(pid, signal) {
  if (!pid) return
  try {
    process.kill(-pid, signal)
  } catch {
    try {
      process.kill(pid, signal)
    } catch {
      // ya terminó
    }
  }
}

let chrome = null
let socket = null

function killChromeSync() {
  if (chrome?.pid) killGroup(chrome.pid, 'SIGKILL')
}

process.on('SIGTERM', () => {
  killChromeSync()
  process.exit(1)
})
process.on('SIGINT', () => {
  killChromeSync()
  process.exit(1)
})
process.on('SIGHUP', () => {
  killChromeSync()
  process.exit(1)
})
process.on('exit', () => {
  killChromeSync()
})

function strayChrome(userData) {
  let listing = ''
  try {
    listing = execFileSync('ps', ['-eo', 'pid=,args='], { encoding: 'utf8' })
  } catch {
    return []
  }
  const needle = `--user-data-dir=${userData}`
  const pids = []
  for (const line of listing.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed.includes(needle)) continue
    const pid = Number(trimmed.split(/\s+/, 1)[0])
    if (pid > 0 && pid !== process.pid) pids.push(pid)
  }
  return pids
}

async function shutdown(userData) {
  try {
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.close()
    }
  } catch {
    // el socket ya estaba cerrado
  }
  socket = null
  if (chrome?.pid) {
    killGroup(chrome.pid, 'SIGTERM')
    await delay(400)
    killChromeSync()
    await delay(200)
  }
  for (const pid of strayChrome(userData)) {
    try {
      process.kill(pid, 'SIGKILL')
    } catch {
      // ya terminó
    }
  }
  await delay(200)
  const left = strayChrome(userData)
  try {
    unlinkSync(pidFile)
  } catch {
    // no se escribió
  }
  if (left.length > 0) {
    throw new Error(`Chrome sigue corriendo (${left.join(', ')}).`)
  }
}

function connect(url) {
  const ws = new WebSocket(url)
  socket = ws
  let next = 0
  const pending = new Map()
  const listeners = []

  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data)
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) reject(new Error(`${message.error.message || 'CDP'}`))
      else resolve(message.result || {})
    } else if (message.method) {
      for (const listener of listeners) listener(message)
    }
  })

  return {
    send(method, params = {}) {
      const id = ++next
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject })
        ws.send(JSON.stringify({ id, method, params }))
      })
    },
    wait(method, timeoutMs) {
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          remove()
          reject(new Error(`tiempo de espera agotado: ${method}`))
        }, timeoutMs)
        function onMessage(message) {
          if (message.method !== method) return
          remove()
          resolve(message.params || {})
        }
        function remove() {
          clearTimeout(timer)
          const index = listeners.indexOf(onMessage)
          if (index >= 0) listeners.splice(index, 1)
        }
        listeners.push(onMessage)
      })
    },
    opened: new Promise((resolve, reject) => {
      ws.addEventListener('open', () => resolve())
      ws.addEventListener('error', () => reject(new Error(`no pude abrir ${url}`)))
    }),
  }
}

async function evaluate(cdp, expression) {
  const result = await cdp.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  })
  if (result.exceptionDetails) {
    const text = result.exceptionDetails.text || 'error en la página'
    throw new Error(text)
  }
  return result.result?.value
}

async function waitFor(cdp, expression, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  let last = null
  while (Date.now() < deadline) {
    last = await evaluate(cdp, expression)
    if (last) return last
    await delay(150)
  }
  throw new Error(`la página no llegó al estado esperado (${expression.slice(0, 80)})`)
}

function pngSize(file) {
  const bytes = readFileSync(file)
  if (bytes.length < 24 || bytes.toString('ascii', 1, 4) !== 'PNG') {
    throw new Error(`${file} no es un PNG`)
  }
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  }
}

async function screenshot(cdp, file) {
  const shot = await cdp.send('Page.captureScreenshot', {
    format: 'png',
    fromSurface: true,
    captureBeyondViewport: false,
  })
  writeFileSync(file, Buffer.from(shot.data, 'base64'))
  const size = pngSize(file)
  if (size.width !== WIDTH || size.height !== HEIGHT) {
    throw new Error(`${path.basename(file)} mide ${size.width}x${size.height}, esperaba ${WIDTH}x${HEIGHT}`)
  }
}

async function openPage(cdp, url) {
  const loaded = cdp.wait('Page.loadEventFired', 30000)
  const nav = await cdp.send('Page.navigate', { url })
  if (nav.errorText) throw new Error(`${url}: ${nav.errorText}`)
  await loaded
  await evaluate(cdp, `Promise.all([...document.images].filter((img) => !img.complete).map((img) => new Promise((resolve) => { img.addEventListener('load', resolve, { once: true }); img.addEventListener('error', resolve, { once: true }); })))`)
}

async function main() {
  mkdirSync(outDir, { recursive: true })
  const userData = path.join(outDir, 'chrome-profile')
  rmSync(userData, { recursive: true, force: true })
  mkdirSync(userData, { recursive: true })

  const bin = chromeBin()
  chrome = spawn(bin, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-software-rasterizer',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-sync',
    '--disable-translate',
    '--metrics-recording-only',
    '--mute-audio',
    '--no-zygote',
    '--disable-breakpad',
    `--user-data-dir=${userData}`,
    '--remote-debugging-port=0',
    `--window-size=${WIDTH},${HEIGHT}`,
    'about:blank',
  ], {
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let chromeLog = ''
  chrome.stdout?.on('data', (chunk) => {
    chromeLog += chunk
  })
  chrome.stderr?.on('data', (chunk) => {
    chromeLog += chunk
  })
  writeFileSync(pidFile, String(chrome.pid))

  const exitPromise = new Promise((resolve, reject) => {
    chrome.once('error', reject)
    chrome.once('exit', (code) => reject(new Error(`Chrome salió antes de tiempo (${code})`)))
  })
  exitPromise.catch(() => {})

  const portFile = path.join(userData, 'DevToolsActivePort')
  const deadline = Date.now() + 20000
  let port = ''
  while (Date.now() < deadline) {
    if (existsSync(portFile)) {
      port = readFileSync(portFile, 'utf8').split('\n')[0].trim()
      if (port) break
    }
    const match = chromeLog.match(/127\.0\.0\.1:(\d+)/)
    if (match) {
      port = match[1]
      break
    }
    await Promise.race([delay(100), exitPromise])
  }
  if (!port) throw new Error('Chrome no abrió el puerto de depuración.')

  const version = await fetch(`http://127.0.0.1:${port}/json/version`).then((response) => {
    if (!response.ok) throw new Error(`DevTools respondió ${response.status}`)
    return response.json()
  })
  const list = await fetch(`http://127.0.0.1:${port}/json/list`).then((response) => response.json())
  const page = list.find((target) => target.type === 'page')
  const wsUrl = page?.webSocketDebuggerUrl || version.webSocketDebuggerUrl
  if (!wsUrl) throw new Error('Chrome no publicó un WebSocket de la página.')

  const cdp = connect(wsUrl)
  await cdp.opened
  await cdp.send('Page.enable')
  await cdp.send('Runtime.enable')
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: WIDTH,
    height: HEIGHT,
    deviceScaleFactor: 1,
    mobile: true,
  })

  await openPage(cdp, `${base}/`)
  await waitFor(
    cdp,
    `Boolean(document.querySelector('[data-catalogo]') && document.body.innerText.includes('Body de algodón') && document.querySelector('[data-abrir]'))`,
    15000,
  )
  const catalogFile = path.join(outDir, 'catalogo.png')
  await screenshot(cdp, catalogFile)

  const clicked = await evaluate(cdp, `(() => { const button = document.querySelector('[data-abrir]'); if (!button) return ''; button.click(); return 'ok'; })()`)
  if (clicked !== 'ok') throw new Error('No está el botón Filtrar y ordenar.')
  await waitFor(
    cdp,
    `(() => { const panel = document.querySelector('[data-panel]'); const dialog = document.querySelector('#catalogo-dialog'); if (!panel || panel.hasAttribute('hidden') || !dialog) return false; const rect = dialog.getBoundingClientRect(); return rect.height > 200 && document.body.innerText.includes('Limpiar'); })()`,
    10000,
  )
  const filtersFile = path.join(outDir, 'filtros.png')
  await screenshot(cdp, filtersFile)

  await openPage(cdp, `${base}/productos/body-de-algodon`)
  await waitFor(
    cdp,
    `(() => { const heading = document.querySelector('h1'); return heading && heading.textContent.includes('Body de algodón'); })()`,
    15000,
  )
  const productFile = path.join(outDir, 'producto.png')
  await screenshot(cdp, productFile)

  process.stdout.write(`${path.basename(catalogFile)} ${path.basename(filtersFile)} ${path.basename(productFile)}\n`)
}

const userDataForCleanup = path.join(outDir, 'chrome-profile')
try {
  await main()
} catch (error) {
  console.error(error?.message || error)
  process.exitCode = 1
} finally {
  try {
    await shutdown(userDataForCleanup)
  } catch (error) {
    console.error(error?.message || error)
    process.exitCode = 1
  }
  rmSync(userDataForCleanup, { recursive: true, force: true })
}
