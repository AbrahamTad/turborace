import type Phaser from 'phaser'
import { curvatureAt, type RaceState } from './race'
import { HORIZON, projectOpponent, VIEW_WIDTH, type RoadEdge } from './road'
import type { CarPose } from './crashEffects'

export const PLAYER_CAR = 'player-car'
const STRAIGHT = 'road-straight'
const LEFT = 'road-left'
const RIGHT = 'road-right'
const OPPONENT_IMAGES = [
  { key: 'opponent-orange', file: 'opponent-orange.webp' },
  { key: 'opponent-silver', file: 'opponent-silver.webp' },
  { key: 'opponent-teal', file: 'opponent-teal.webp' },
]
const IMAGES: { key: string; file: string; horizon?: number }[] = [
  { key: PLAYER_CAR, file: 'player-car.png' },
  ...OPPONENT_IMAGES,
  // Each scenery crop ends above the road in the original photo.
  { key: STRAIGHT, file: 'road-straight.webp', horizon: 372 },
  { key: LEFT, file: 'road-left.webp', horizon: 370 },
  { key: RIGHT, file: 'road-right.webp', horizon: 344 },
]
const STRAIGHT_CURVE = 0.00015
const FULL_TURN_CURVE = 0.001
const SCENERY_WIDTH = VIEW_WIDTH + 36
const HORIZON_FADE = 18
const CAR_TEXTURE_WIDTH = 288
const CAR_SHADOW = 'car-shadow'

export function preloadRaceImages(scene: Phaser.Scene) {
  // Load each supplied image once before drawing the race.
  for (const { key, file } of IMAGES) {
    if (!scene.textures.exists(key)) {
      scene.load.image(`source-${key}`, `${import.meta.env.BASE_URL}assets/${file}`)
    }
  }
}

export function prepareRaceImages(scene: Phaser.Scene) {
  for (const { key, horizon } of IMAGES) {
    const sourceKey = `source-${key}`
    if (!scene.textures.exists(sourceKey)) continue
    const source = scene.textures.get(sourceKey).getSourceImage()
    if (!(source instanceof HTMLImageElement)) continue

    const width = horizon ? SCENERY_WIDTH : CAR_TEXTURE_WIDTH
    const height = horizon ? HORIZON : Math.round(width * source.naturalHeight / source.naturalWidth)
    const texture = scene.textures.createCanvas(key, width, height)
    if (!texture) continue
    const context = texture.context

    if (!horizon) {
      context.drawImage(source, 0, 0, width, height)
    } else {
      // Crop the horizon at the photo's original proportions and blend into the ground.
      const cropHeight = height * source.naturalWidth / width
      context.drawImage(source, 0, horizon - cropHeight, source.naturalWidth, cropHeight, 0, 0, width, height)
      const fade = context.createLinearGradient(0, height - HORIZON_FADE, 0, height)
      fade.addColorStop(0, 'transparent')
      fade.addColorStop(1, 'black')
      context.globalCompositeOperation = 'destination-out'
      context.fillStyle = fade
      context.fillRect(0, height - HORIZON_FADE, width, HORIZON_FADE)
      context.globalCompositeOperation = 'source-over'
    }

    texture.refresh()
    // Keep the smaller drawing texture and release the full-size image.
    scene.textures.remove(sourceKey)
  }
}

export function createCarShadow(scene: Phaser.Scene) {
  if (!scene.textures.exists(CAR_SHADOW)) {
    const texture = scene.textures.createCanvas(CAR_SHADOW, 64, 64)!
    const context = texture.context
    const shadow = context.createRadialGradient(32, 32, 4, 32, 32, 32)
    shadow.addColorStop(0, 'rgba(0, 0, 0, 0.8)')
    shadow.addColorStop(0.55, 'rgba(0, 0, 0, 0.55)')
    shadow.addColorStop(1, 'transparent')
    context.fillStyle = shadow
    context.fillRect(0, 0, 64, 64)
    texture.refresh()
  }
  return scene.add.image(0, 0, CAR_SHADOW).setDisplaySize(150, 34)
}

export function placeCar(
  car: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics,
  shadow: Phaser.GameObjects.Image,
  x: number,
  y: number,
  size: number,
  steeringAngle: number,
  pose: CarPose,
) {
  // Both objects follow the same wheel anchor through a jolt.
  const wheelX = x + pose.x * size
  const wheelY = y + pose.y * size
  const rotation = steeringAngle + pose.angle
  car.setPosition(wheelX, wheelY).setRotation(rotation)
  shadow.setPosition(wheelX, wheelY - 2 * size).setRotation(rotation)
}

export function createOpponentView(scene: Phaser.Scene) {
  const sprites = OPPONENT_IMAGES.map(({ key }) => {
    const shadow = createCarShadow(scene)
    if (scene.textures.exists(key)) {
      return { shadow, car: scene.add.image(0, 0, key).setOrigin(0.5, 1) }
    }
    const car = scene.textures.exists(PLAYER_CAR)
      ? scene.add.image(0, 0, PLAYER_CAR).setOrigin(0.5, 0.875)
      : null
    return { shadow, car }
  })

  return (edges: RoadEdge[], opponents: RaceState[], pose: (index: number) => CarPose) => {
    opponents.forEach(({ distance, lateral, lateralSpeed }, index) => {
      const { car, shadow } = sprites[index]
      const contact = projectOpponent(edges, distance, lateral)
      const visible = Boolean(contact && contact.alpha > 0 && car)
      car?.setVisible(visible)
      shadow.setVisible(visible)
      if (!contact || !visible || !car) return

      const { x, y, size, alpha } = contact
      // Draw nearer cars over distant ones and keep each shadow at wheel height.
      placeCar(car, shadow, x, y, size, lateralSpeed * 0.008, pose(index + 1))
      car.setScale(124 * size / car.width).setAlpha(alpha).setDepth(y)
      shadow.setDisplaySize(132 * size, 28 * size)
        .setAlpha(alpha).setDepth(y - 0.1)
    })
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
  const straight = scene.add.image(VIEW_WIDTH / 2, 0, '__DEFAULT').setOrigin(0.5, 0)
  const turn = scene.add.image(VIEW_WIDTH / 2, 0, '__DEFAULT').setOrigin(0.5, 0)
  let lastDistance = Number.NaN
  let lastLateral = Number.NaN

  return (distance: number, lateral: number) => {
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
  }
}
