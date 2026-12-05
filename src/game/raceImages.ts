import type Phaser from 'phaser'
import { curvatureAt } from './race'
import { HORIZON, VIEW_WIDTH, type RoadEdge } from './road'
import { createRoadside, prepareAsphalt, prepareRoadside } from './roadside'

export const PLAYER_CAR = 'player-car'
const STRAIGHT = 'road-straight'
const LEFT = 'road-left'
const RIGHT = 'road-right'
// These photo coordinates mark where the scenery ends and the asphalt starts.
const SCENERY = {
  [STRAIGHT]: [[372, 780, 970], [400, 622, 991], [440, 455, 1114], [500, 298, 1285], [580, 97, 1508]],
  [LEFT]: [[374, 272, 983], [400, 357, 1060], [440, 413, 1196], [480, 386, 1319], [560, 205, 1532]],
  [RIGHT]: [[344, 910, 1244], [380, 687, 1220], [420, 465, 1170], [460, 303, 1179], [530, 80, 1308]],
} as const
const IMAGES = [
  { key: PLAYER_CAR, file: 'player-car.png', photoEdges: undefined },
  ...Object.entries(SCENERY).map(([key, photoEdges]) => ({ key, file: `${key}.webp`, photoEdges })),
]
const STRAIGHT_CURVE = 0.00015
const FULL_TURN_CURVE = 0.001
const SCENERY_WIDTH = VIEW_WIDTH + 36
const HORIZON_FADE = 24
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
  const roadsides = new Map<string, HTMLCanvasElement>()
  let asphalt: HTMLCanvasElement | undefined
  for (const { key, photoEdges } of IMAGES) {
    const sourceKey = `source-${key}`
    if (!scene.textures.exists(sourceKey)) continue
    const source = scene.textures.get(sourceKey).getSourceImage()
    if (!(source instanceof HTMLImageElement)) continue

    const width = photoEdges ? SCENERY_WIDTH : CAR_TEXTURE_WIDTH
    const height = photoEdges ? HORIZON + HORIZON_FADE : Math.round(width * source.naturalHeight / source.naturalWidth)
    const texture = scene.textures.createCanvas(key, width, height)
    if (!texture) continue
    const context = texture.context

    if (!photoEdges) {
      context.drawImage(source, 0, 0, width, height)
    } else {
      const photoHorizon = photoEdges[0][0]
      context.drawImage(source, 0, 0, source.naturalWidth, photoHorizon, 0, 0, width, HORIZON)
      // Fade the bottom of the sky photo into the projected roadside.
      context.save()
      context.translate(0, height)
      context.scale(1, -1)
      context.drawImage(source, 0, photoHorizon - 12, source.naturalWidth, 12, 0, 0, width, HORIZON_FADE)
      context.restore()
      const fade = context.createLinearGradient(0, HORIZON, 0, height)
      fade.addColorStop(0, 'transparent')
      fade.addColorStop(1, 'black')
      context.globalCompositeOperation = 'destination-out'
      context.fillStyle = fade
      context.fillRect(0, HORIZON, width, HORIZON_FADE)
      context.globalCompositeOperation = 'source-over'

      roadsides.set(key, prepareRoadside(source, photoEdges))
      if (key === STRAIGHT) asphalt = prepareAsphalt(source)
    }

    texture.refresh()
    // Keep the smaller drawing texture and release the full-size image.
    scene.textures.remove(sourceKey)
  }
  return { roadsides, asphalt }
}

function showScenery(image: Phaser.GameObjects.Image, key: string, alpha: number, x: number) {
  if (alpha <= 0 || !image.scene.textures.exists(key)) {
    image.setVisible(false)
    return
  }

  if (image.texture.key !== key) image.setTexture(key)
  image.setX(x).setAlpha(alpha).setVisible(true)
}

export function createScenery(scene: Phaser.Scene, { roadsides, asphalt }: ReturnType<typeof prepareRaceImages>) {
  const drawRoadside = createRoadside(scene, asphalt)
  const straight = scene.add.image(VIEW_WIDTH / 2, 0, '__DEFAULT').setOrigin(0.5, 0)
  const turn = scene.add.image(VIEW_WIDTH / 2, 0, '__DEFAULT').setOrigin(0.5, 0)
  let lastDistance = Number.NaN
  let lastLateral = Number.NaN

  return (distance: number, lateral: number, road: RoadEdge[]) => {
    if (distance === lastDistance && lateral === lastLateral) return
    lastDistance = distance
    lastLateral = lateral
    // The same curve that shapes the road picks left or right scenery.
    const curve = curvatureAt(distance)
    const turnKey = curve < 0 ? LEFT : RIGHT
    // Near zero the scenery is straight. Stronger bends fade in the turn image.
    const progress = Math.max(0, Math.min(1,
      (Math.abs(curve) - STRAIGHT_CURVE) / (FULL_TURN_CURVE - STRAIGHT_CURVE),
    ))
    const blend = scene.textures.exists(turnKey) ? progress ** 2 * (3 - 2 * progress) : 0

    // Shift the distant scenery just a little when the car steers.
    const x = VIEW_WIDTH / 2 - lateral * 1.25
    showScenery(straight, STRAIGHT, blend < 1 ? 1 : 0, x)
    showScenery(turn, turnKey, blend, x)
    drawRoadside(road, roadsides.get(STRAIGHT), roadsides.get(turnKey), blend)
  }
}
