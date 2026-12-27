import type Phaser from 'phaser'
import { trackOffset } from './race'
import { assets, roadsideKeys } from './raceAssets'
import {
  CAMERA_HEIGHT, CAMERA_LAG, CAMERA_LATERAL, FOCAL_LENGTH, GUARDRAIL_OFFSET,
  HORIZON, roadVisibility, VIEW_HEIGHT, VIEW_WIDTH, type RoadEdge,
} from './road'

const GROUND_TOP = HORIZON - 18
const GROUND_HEIGHT = VIEW_HEIGHT - GROUND_TOP
const GROUND = 'roadside-ground'
const GRAVEL = roadsideKeys.gravel
const FOREST_FLOOR = roadsideKeys.forest
const MEADOW_FLOOR = roadsideKeys.meadow
const PINES = { key: roadsideKeys.pines, width: 16, setback: 16, innerEdge: 0.13 }
const ROCK_BANK = { key: roadsideKeys.rock, width: 23, setback: 15, innerEdge: 0.1 }
const LEAFY_TREES = { key: roadsideKeys.trees, width: 23, setback: 15, innerEdge: 0.14 }
const BRUSH = { key: roadsideKeys.brush, width: 13, setback: 13.5, innerEdge: 0.22 }
const SURFACES = [GRAVEL, FOREST_FLOOR, MEADOW_FLOOR]
const PROPS = [PINES, ROCK_BANK, LEAFY_TREES, BRUSH]
const GROUND_SCALE = 0.5
const TILE_METRES = 22
const TRANSITION_METRES = 35
const PROP_SPACING = 15
const POST_SPACING = 15
const SIDES = [-1, 1]

// Set the roadside by distance so the same scenery returns on each lap.
const SECTIONS = [
  { start: 230, ground: GRAVEL, left: [PINES, BRUSH, PINES], right: [ROCK_BANK, ROCK_BANK, BRUSH] },
  { start: 455, ground: MEADOW_FLOOR, left: [BRUSH, BRUSH, PINES, BRUSH], right: [BRUSH, null, BRUSH] },
  { start: 665, ground: FOREST_FLOOR, left: [PINES, PINES, BRUSH], right: [PINES, BRUSH, PINES] },
  { start: 850, ground: FOREST_FLOOR, left: [LEAFY_TREES, BRUSH, LEAFY_TREES], right: [LEAFY_TREES, LEAFY_TREES, BRUSH] },
]

function roadsideSection(offset: number) {
  for (let index = SECTIONS.length - 1; index >= 0; index--) {
    if (offset >= SECTIONS[index].start) return index
  }
  return SECTIONS.length - 1 // The woodland continues past the finish line.
}

export function preloadRoadside(scene: Phaser.Scene) {
  for (const key of [...SURFACES, ...PROPS.map(prop => prop.key)]) {
    if (!scene.textures.exists(key) && !scene.textures.exists(`${key}-blended`)) {
      scene.load.image(key, `${assets}${key}.webp`)
    }
  }
}

export function createGround(scene: Phaser.Scene) {
  const width = VIEW_WIDTH * GROUND_SCALE
  const height = GROUND_HEIGHT * GROUND_SCALE
  const texture = scene.textures.createCanvas(GROUND, width, height)!
  const context = texture.context
  const surfaces = new Map<string, HTMLImageElement>()
  for (const key of SURFACES) {
    if (!scene.textures.exists(key)) continue
    const source = scene.textures.get(key).getSourceImage()
    if (source instanceof HTMLImageElement) surfaces.set(key, source)
  }
  const shade = context.createLinearGradient(0, 0, 0, height)
  shade.addColorStop(0, '#41464a')
  shade.addColorStop(0.22, 'rgba(42, 44, 44, 0.5)')
  shade.addColorStop(1, 'rgba(28, 27, 24, 0.28)')

  scene.add.image(0, GROUND_TOP, texture.key).setOrigin(0).setDisplaySize(VIEW_WIDTH, GROUND_HEIGHT)
  scene.events.once('shutdown', () => scene.textures.remove(texture.key))

  // Sample the ground with the same camera height and depth as the road.
  const rows = Array.from({ length: height }, (_, row) => {
    const heightBelowHorizon = GROUND_TOP + row / GROUND_SCALE - HORIZON
    const scale = heightBelowHorizon / CAMERA_HEIGHT
    const alpha = Math.min(1, (heightBelowHorizon - 10) / 55)
    return { row, depth: FOCAL_LENGTH / scale, tileWidth: scale * TILE_METRES * GROUND_SCALE, alpha }
  }).filter(({ tileWidth }) => tileWidth >= 28)
  let lastDistance = Number.NaN
  let lastLateral = Number.NaN

  function drawRow(source: HTMLImageElement, tileY: number, row: number, tileWidth: number, firstX: number, alpha: number) {
    context.globalAlpha = alpha
    const sourceY = (tileY - Math.floor(tileY)) * (source.naturalHeight - 1)
    for (let x = firstX; x < width; x += tileWidth) {
      context.drawImage(source, 0, sourceY, source.naturalWidth, 1, x, row, tileWidth + 0.25, 1)
    }
  }

  return (distance: number, lateral: number) => {
    if (Math.abs(distance - lastDistance) < 0.6 && Math.abs(lateral - lastLateral) < 0.15) return
    lastDistance = distance
    lastLateral = lateral
    context.fillStyle = '#363431'
    context.fillRect(0, 0, width, height)

    for (const { row, depth, tileWidth, alpha } of rows) {
      const worldDistance = distance - CAMERA_LAG + depth
      const offset = trackOffset(worldDistance)
      const index = roadsideSection(offset)
      const section = SECTIONS[index]
      const surface = surfaces.get(section.ground) ?? surfaces.get(GRAVEL)
      if (!surface) continue

      const tileY = worldDistance / TILE_METRES
      const center = width / 2 - lateral * CAMERA_LATERAL / TILE_METRES * tileWidth
      const firstX = center - Math.ceil(center / tileWidth) * tileWidth
      // Blend the materials where one roadside section meets the next.
      const transition = trackOffset(offset - section.start) / TRANSITION_METRES
      const previous = surfaces.get(SECTIONS[(index + SECTIONS.length - 1) % SECTIONS.length].ground)
      if (transition < 1 && previous && previous !== surface) {
        drawRow(previous, tileY, row, tileWidth, firstX, alpha)
        drawRow(surface, tileY, row, tileWidth, firstX, alpha * transition ** 2 * (3 - 2 * transition))
      } else {
        drawRow(surface, tileY, row, tileWidth, firstX, alpha)
      }
    }
    context.globalAlpha = 1
    context.fillStyle = shade
    context.fillRect(0, 0, width, height)
    texture.refresh()
  }
}

// Give each rail the same curve and scale as the edge of the road beside it.
function beam(
  graphics: Phaser.GameObjects.Graphics, near: RoadEdge, far: RoadEdge,
  nearX: number, farX: number, top: number, bottom: number, color: number, alpha: number,
) {
  graphics.fillStyle(color, alpha).beginPath()
    .moveTo(farX, far.y - far.scale * top)
    .lineTo(nearX, near.y - near.scale * top)
    .lineTo(nearX, near.y - near.scale * bottom)
    .lineTo(farX, far.y - far.scale * bottom)
    .closePath().fillPath()
}

function prepareProp(scene: Phaser.Scene, key: string, softenOuterEdge: boolean) {
  const blendedKey = `${key}-blended`
  if (scene.textures.exists(blendedKey)) return blendedKey
  if (!scene.textures.exists(key)) return undefined
  const source = scene.textures.get(key).getSourceImage()
  if (!(source instanceof HTMLImageElement)) return undefined

  const { naturalWidth: width, naturalHeight: height } = source
  const texture = scene.textures.createCanvas(blendedKey, width, height)!
  const context = texture.context
  context.drawImage(source, 0, 0)
  // Soften the foot of the cutout so it meets the gravel naturally.
  context.globalCompositeOperation = 'destination-in'
  const base = context.createLinearGradient(0, height * 0.9, 0, height)
  base.addColorStop(0, 'black')
  base.addColorStop(1, 'transparent')
  context.fillStyle = base
  context.fillRect(0, 0, width, height)
  if (softenOuterEdge) {
    const outer = context.createLinearGradient(width * 0.9, 0, width, 0)
    outer.addColorStop(0, 'black')
    outer.addColorStop(1, 'transparent')
    context.fillStyle = outer
    context.fillRect(0, 0, width, height)
  }
  texture.refresh()
  scene.textures.remove(key)
  return blendedKey
}

export function createRoadsideProps(scene: Phaser.Scene) {
  const layer = scene.add.container()
  const sprites: Phaser.GameObjects.Image[] = []
  const textures = new Map(PROPS.map(({ key }) => [key, prepareProp(scene, key, key === ROCK_BANK.key)]))

  return (edges: RoadEdge[]) => {
    let used = 0
    // Place whole cutouts behind the rail and scale both axes together.
    for (let index = edges.length - 1; index >= 0; index--) {
      const edge = edges[index]
      const offset = trackOffset(edge.distance)
      if (offset % PROP_SPACING !== 0) continue
      const slot = Math.floor(offset / (2 * PROP_SPACING))
      const left = offset % (2 * PROP_SPACING) === 0
      const section = SECTIONS[roadsideSection(offset)]
      const lineup = left ? section.left : section.right
      const prop = lineup[slot % lineup.length]
      if (!prop) continue
      const key = textures.get(prop.key)
      const alpha = roadVisibility(edge)
      if (alpha === 0 || !key) continue

      const originX = left ? 1 - prop.innerEdge : prop.innerEdge
      const width = prop.width * (slot % 2 === 0 ? 1 : 0.84) * edge.scale
      const x = edge.x + (left ? -1 : 1) * prop.setback * edge.scale
      if (x + (1 - originX) * width < 0 || x - originX * width > VIEW_WIDTH) continue

      let sprite = sprites[used++]
      if (!sprite) {
        sprite = scene.add.image(0, 0, key)
        sprites.push(sprite)
        layer.add(sprite)
      }
      if (sprite.texture.key !== key) sprite.setTexture(key)
      sprite.setOrigin(originX, 0.97).setPosition(x, edge.y).setScale(width / sprite.width)
        .setAlpha(alpha).setVisible(true)
    }
    for (let index = used; index < sprites.length; index++) sprites[index].setVisible(false)
  }
}

export function drawRoadside(graphics: Phaser.GameObjects.Graphics, edges: RoadEdge[]) {
  graphics.clear()
  for (let index = edges.length - 2; index >= 0; index--) {
    const near = edges[index]
    const far = edges[index + 1]
    const alpha = roadVisibility(near)
    for (const side of SIDES) {
      const nearX = near.x + side * near.halfWidth * GUARDRAIL_OFFSET
      const farX = far.x + side * far.halfWidth * GUARDRAIL_OFFSET
      if (near.distance % POST_SPACING === 0) {
        const postWidth = 0.1 * near.scale
        graphics.fillStyle(0x171816, alpha * 0.38)
          .fillEllipse(nearX, near.y, 0.7 * near.scale, 0.15 * near.scale)
        graphics.fillStyle(0x5e625f, alpha)
          .fillRect(nearX - postWidth / 2, near.y - 0.7 * near.scale, postWidth, 0.7 * near.scale)
      }
      beam(graphics, near, far, nearX, farX, 0.78, 0.56, 0x7d8483, alpha)
      beam(graphics, near, far, nearX, farX, 0.78, 0.73, 0xbfc4bf, alpha)
      beam(graphics, near, far, nearX, farX, 0.6, 0.56, 0x4d5657, alpha)
    }
  }
}
