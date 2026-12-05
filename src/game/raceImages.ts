import type Phaser from 'phaser'
import { CURVES, trackOffset } from './race'
import { HORIZON, VIEW_WIDTH } from './road'

export const PLAYER_CAR = 'player-car'
const STRAIGHT = 'road-straight'
const BEND_SCENERY = ['road-right', 'road-left', 'road-right-alt', 'road-scurve']
const IMAGES = [
  { key: PLAYER_CAR, file: 'player-car.png' },
  ...[STRAIGHT, ...BEND_SCENERY].map(key => ({ key, file: `${key}.webp` })),
]
const SECTIONS = [
  { start: 0, image: STRAIGHT },
  ...CURVES.map(({ start }, index) => ({ start, image: BEND_SCENERY[index] })),
  { start: CURVES[CURVES.length - 1].end, image: STRAIGHT },
]
const BLEND_DISTANCE = 32
const SCENERY_WIDTH = VIEW_WIDTH + 36
const CAR_TEXTURE_WIDTH = 288

export function preloadRaceImages(scene: Phaser.Scene) {
  // Load each supplied image once before drawing the race.
  for (const { key, file } of IMAGES) {
    if (!scene.textures.exists(key)) {
      scene.load.image(`source-${key}`, `${import.meta.env.BASE_URL}assets/${file}`)
    }
  }
}

export function prepareRaceImages(scene: Phaser.Scene) {
  for (const { key } of IMAGES) {
    const sourceKey = `source-${key}`
    if (!scene.textures.exists(sourceKey)) continue
    const source = scene.textures.get(sourceKey).getSourceImage()
    if (!(source instanceof HTMLImageElement)) continue

    const isCar = key === PLAYER_CAR
    const width = isCar ? CAR_TEXTURE_WIDTH : SCENERY_WIDTH
    const height = isCar ? Math.round(width * source.naturalHeight / source.naturalWidth) : HORIZON
    const texture = scene.textures.createCanvas(key, width, height)
    if (!texture) continue

    if (isCar) {
      texture.context.drawImage(source, 0, 0, width, height)
    } else {
      // Copy only the sky and mountains so the photo never shows a second road.
      const cropBottom = Math.floor(source.naturalHeight * 0.38)
      const cropWidth = Math.min(source.naturalWidth, cropBottom * width / height)
      const cropHeight = cropWidth * height / width
      texture.context.drawImage(
        source, (source.naturalWidth - cropWidth) / 2, cropBottom - cropHeight,
        cropWidth, cropHeight, 0, 0, width, height,
      )

      const fade = texture.context.createLinearGradient(0, height - 14, 0, height)
      fade.addColorStop(0, 'rgba(38, 67, 62, 0)')
      fade.addColorStop(1, '#26433e')
      texture.context.fillStyle = fade
      texture.context.fillRect(0, height - 14, width, 14)
    }

    texture.refresh()
    // Keep the smaller drawing texture and release the full-size image.
    scene.textures.remove(sourceKey)
  }
}

function showScenery(image: Phaser.GameObjects.Image, key: string, alpha: number, x: number) {
  if (alpha <= 0 || !image.scene.textures.exists(key)) {
    image.setVisible(false)
    return
  }

  if (image.texture.key !== key) image.setTexture(key)
  image.setX(x).setAlpha(alpha).setVisible(true)
}

export function createScenery(scene: Phaser.Scene) {
  const previous = scene.add.image(VIEW_WIDTH / 2, 0, '__DEFAULT').setOrigin(0.5, 0)
  const current = scene.add.image(VIEW_WIDTH / 2, 0, '__DEFAULT').setOrigin(0.5, 0)

  return (distance: number, lateral: number) => {
    const offset = trackOffset(distance)
    let index = 0
    while (index + 1 < SECTIONS.length && offset >= SECTIONS[index + 1].start) index++

    const section = SECTIONS[index]
    const prior = SECTIONS[(index + SECTIONS.length - 1) % SECTIONS.length]
    const previousKey = scene.textures.exists(prior.image) ? prior.image : STRAIGHT
    const currentKey = scene.textures.exists(section.image) ? section.image : STRAIGHT
    const progress = Math.min(1, (offset - section.start) / BLEND_DISTANCE)
    // Fade in the next scene as the car drives into the new section.
    const blend = previousKey === currentKey ? 1 : progress ** 2 * (3 - 2 * progress)
    // Shift the distant scenery just a little when the car steers.
    const x = VIEW_WIDTH / 2 - lateral * 1.25
    showScenery(previous, previousKey, blend < 1 ? 1 : 0, x)
    showScenery(current, currentKey, blend, x)
  }
}
