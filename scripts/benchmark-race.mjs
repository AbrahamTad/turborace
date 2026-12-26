import { chromium } from '@playwright/test'

const urls = process.argv.slice(2)
if (!urls.length) throw new Error('Provide one or two production preview URLs.')
const runs = Number(process.env.BENCH_RUNS ?? 5)
const sampleMs = 8000
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
console.error(`Chromium ${browser.version()}, ${runs} runs per URL`)

function percentile(values, proportion) {
  return [...values].sort((a, b) => a - b)[Math.ceil(values.length * proportion) - 1]
}

async function measure(url) {
  const origin = new URL(url).origin
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })
  try {
    await context.route('**/*', route => {
      const request = route.request()
      const target = new URL(request.url())
      // Keep accounts and remote latency out of the game-loading measurement.
      if (target.pathname.startsWith('/rest/v1/')) return route.fulfill({ json: [] })
      return target.origin === origin ? route.continue() : route.abort()
    })
    await context.addInitScript(() => {
      const requestFrame = window.requestAnimationFrame.bind(window)
      const contexts = new WeakMap()
      const getContext = HTMLCanvasElement.prototype.getContext
      window.raceBenchmark = { frames: [], recording: false }
      HTMLCanvasElement.prototype.getContext = function (type, ...args) {
        const result = getContext.call(this, type, ...args)
        if (result) contexts.set(this, type)
        return result
      }

      const observer = new MutationObserver(() => {
        const menuImage = document.querySelector('.race-screen__art')
        if (!menuImage) return
        observer.disconnect()
        const benchmark = window.raceBenchmark
        benchmark.readyMs = performance.now()
        benchmark.renderer = contexts.get(document.querySelector('.game__mount canvas'))
        benchmark.menuImage = menuImage.decode().then(() => performance.now())
      })
      observer.observe(document, { childList: true, subtree: true })

      // Measure the RAF callbacks that submit Phaser WebGL draw calls. The
      // timed work includes CPU-side update and render submission.
      const benchmark = window.raceBenchmark
      let draws = 0
      for (const method of ['drawArrays', 'drawElements']) {
        const original = WebGLRenderingContext.prototype[method]
        WebGLRenderingContext.prototype[method] = function (...args) {
          draws++
          return original.apply(this, args)
        }
      }
      window.requestAnimationFrame = callback => requestFrame(time => {
        if (!benchmark.recording) return callback(time)
        const start = performance.now()
        const before = draws
        callback(time)
        if (draws > before) benchmark.frames.push([time, performance.now() - start])
      })
    })
    const page = await context.newPage()
    const cdp = await context.newCDPSession(page)
    await cdp.send('Network.enable')
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false, latency: 40, downloadThroughput: 1_250_000, uploadThroughput: 625_000,
    })
    await page.goto(url, { waitUntil: 'commit' })
    await page.getByRole('button', { name: 'Start race' }).waitFor()
    const loading = await page.evaluate(async () => {
      const { readyMs, menuImage } = window.raceBenchmark
      return { readyMs, menuImageMs: await menuImage }
    })
    await page.getByRole('button', { name: 'Start race' }).click()
    await page.keyboard.down('ArrowUp')
    await page.waitForTimeout(1000)
    const { frames, renderer } = await page.evaluate(async duration => {
      const benchmark = window.raceBenchmark
      benchmark.recording = true
      await new Promise(resolve => setTimeout(resolve, duration))
      benchmark.recording = false
      return benchmark
    }, sampleMs)
    await page.keyboard.up('ArrowUp')
    const intervals = frames.slice(1).map(([time], index) => time - frames[index][0])
    if (intervals.length < 60 || intervals.some(interval => interval <= 0)) {
      throw new Error(`Could not isolate Phaser frames (${renderer}, ${frames.length} samples).`)
    }
    const cpu = frames.map(([, duration]) => duration)
    return {
      ...loading, renderer: renderer ?? 'canvas or undetected',
      fps: 1000 * intervals.length / intervals.reduce((total, interval) => total + interval, 0),
      frameP50: percentile(intervals, 0.5), frameP95: percentile(intervals, 0.95),
      cpuP50: percentile(cpu, 0.5), cpuP95: percentile(cpu, 0.95),
    }
  } finally {
    await context.close()
  }
}

try {
  for (let run = 0; run < runs; run++) {
    for (const url of run % 2 ? [...urls].reverse() : urls) {
      console.log(JSON.stringify({ url, run: run + 1, ...await measure(url) }))
    }
  }
} finally {
  await browser.close()
}
