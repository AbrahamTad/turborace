import type Phaser from 'phaser'
import { trackOffset } from './race'
import { GUARDRAIL_OFFSET, HORIZON, roadVisibility, VIEW_HEIGHT, VIEW_WIDTH, type RoadEdge } from './road'

const GROUND_TOP = HORIZON - 18
const GROUND_HEIGHT = VIEW_HEIGHT - GROUND_TOP
const GROUND = 'roadside-ground'
const POST_SPACING = 15
const SIDES = [-1, 1]

export function createGround(scene: Phaser.Scene) {
  if (!scene.textures.exists(GROUND)) {
    const texture = scene.textures.createCanvas(GROUND, 2, GROUND_HEIGHT)!
    const context = texture.context
    const shade = context.createLinearGradient(0, 0, 0, GROUND_HEIGHT)
    shade.addColorStop(0, '#4d5148')
    shade.addColorStop(0.26, '#41413a')
    shade.addColorStop(1, '#2c2a26')
    context.fillStyle = shade
    context.fillRect(0, 0, 2, GROUND_HEIGHT)
    texture.refresh()
  }
  scene.add.image(0, GROUND_TOP, GROUND).setOrigin(0).setDisplaySize(VIEW_WIDTH, GROUND_HEIGHT)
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

function drawRock(graphics: Phaser.GameObjects.Graphics, edge: RoadEdge, side: number, alpha: number) {
  const { y, scale, halfWidth } = edge
  const x = edge.x + side * halfWidth * 2.25
  graphics.fillStyle(0x161715, alpha * 0.35).fillEllipse(x, y, 2.5 * scale, 0.42 * scale)
  graphics.fillStyle(0x4f4d45, alpha).beginPath().moveTo(x - scale, y)
    .lineTo(x - 0.55 * scale, y - 0.55 * scale).lineTo(x + 0.32 * scale, y - 0.66 * scale)
    .lineTo(x + 0.9 * scale, y - 0.12 * scale).lineTo(x + 0.6 * scale, y + 0.08 * scale)
    .closePath().fillPath()
  graphics.fillStyle(0x67645a, alpha).fillTriangle(x - scale, y,
    x - 0.55 * scale, y - 0.55 * scale, x + 0.32 * scale, y - 0.66 * scale)
}

export function drawRoadside(graphics: Phaser.GameObjects.Graphics, edges: RoadEdge[]) {
  graphics.clear()
  for (let index = edges.length - 2; index >= 0; index--) {
    const near = edges[index]
    const far = edges[index + 1]
    const alpha = roadVisibility(near)
    const offset = trackOffset(near.distance)
    // Place a few rocks beyond the rails so they get larger as the car approaches.
    if (offset % 45 === 10) drawRock(graphics, near, -1, alpha)
    if (offset % 55 === 25) drawRock(graphics, near, 1, alpha)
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
