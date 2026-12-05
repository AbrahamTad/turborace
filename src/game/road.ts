import type Phaser from 'phaser'
import { curvatureAt, GATES, ROAD_HALF_WIDTH, trackOffset, type RaceState } from './race'

export const VIEW_WIDTH = 960
export const VIEW_HEIGHT = 540
export const CAR_Y = 440

export const HORIZON = 190
export const ROAD_SHOULDER = 1.055
const FOCAL_LENGTH = 490
const CAMERA_HEIGHT = (CAR_Y - HORIZON) * 10 / FOCAL_LENGTH
const SEGMENT_LENGTH = 5
const DRAW_SEGMENTS = 46

export interface RoadEdge {
  distance: number
  x: number
  y: number
  halfWidth: number
}

// Draw the scenery once so it stays still while the road moves past the car.
export function drawBackdrop(graphics: Phaser.GameObjects.Graphics) {
  graphics.fillStyle(0x1d254a).fillRect(0, 0, VIEW_WIDTH, HORIZON)
  graphics.fillStyle(0x362e59).fillRect(0, 105, VIEW_WIDTH, HORIZON - 105)
  graphics.fillStyle(0xd2a9ea).fillCircle(686, 108, 38)

  function ridge(color: number, peaks: [number, number][]) {
    graphics.fillStyle(color).beginPath().moveTo(0, HORIZON)
    for (const [x, y] of peaks) graphics.lineTo(x, y)
    graphics.lineTo(VIEW_WIDTH, HORIZON + 12).lineTo(0, HORIZON + 12).closePath().fillPath()
  }

  ridge(0x2d3b5e, [[0, 146], [138, 82], [256, 150], [430, 103], [571, 165], [781, 117], [960, 151]])
  ridge(0x192e41, [[0, 165], [104, 151], [275, 178], [382, 145], [529, 184], [822, 151], [960, 163]])
  graphics.fillStyle(0x393834).fillRect(0, HORIZON, VIEW_WIDTH, VIEW_HEIGHT - HORIZON)
}

function strip(
  graphics: Phaser.GameObjects.Graphics,
  near: RoadEdge,
  far: RoadEdge,
  left: number,
  right: number,
  color: number,
  alpha = 1,
) {
  graphics.fillStyle(color, alpha).beginPath()
    .moveTo(far.x + far.halfWidth * left, far.y)
    .lineTo(far.x + far.halfWidth * right, far.y)
    .lineTo(near.x + near.halfWidth * right, near.y)
    .lineTo(near.x + near.halfWidth * left, near.y)
    .closePath().fillPath()
}

function drawFinish(graphics: Phaser.GameObjects.Graphics, near: RoadEdge, far: RoadEdge) {
  const middle = {
    distance: (near.distance + far.distance) / 2,
    x: (near.x + far.x) / 2,
    y: (near.y + far.y) / 2,
    halfWidth: (near.halfWidth + far.halfWidth) / 2,
  }
  for (let tile = 0; tile < 10; tile++) {
    const left = -1 + tile * 0.2
    const right = left + 0.2
    strip(graphics, near, middle, left, right, tile % 2 ? 0x202239 : 0xe9f1fb)
    strip(graphics, middle, far, left, right, tile % 2 ? 0xe9f1fb : 0x202239)
  }
}

export function projectRoad(state: RaceState) {
  const camera = state.distance - 10
  const first = Math.ceil((camera + 2) / SEGMENT_LENGTH) * SEGMENT_LENGTH
  const edges: RoadEdge[] = []
  let lastDistance = camera
  let heading = 0
  let center = 0

  // Follow the bends ahead of the car and draw faraway road strips smaller.
  for (let index = 0; index <= DRAW_SEGMENTS; index++) {
    const distance = first + index * SEGMENT_LENGTH
    const step = distance - lastDistance
    const curve = curvatureAt((lastDistance + distance) / 2)
    center += heading * step + curve * step * step / 2
    heading += curve * step
    lastDistance = distance
    const scale = FOCAL_LENGTH / (distance - camera)
    edges.push({
      distance,
      x: VIEW_WIDTH / 2 + (center - state.lateral * 0.76) * scale,
      y: HORIZON + CAMERA_HEIGHT * scale,
      halfWidth: ROAD_HALF_WIDTH * scale,
    })
  }
  return edges
}

export function drawRoad(graphics: Phaser.GameObjects.Graphics, edges: RoadEdge[], textured: boolean) {
  graphics.clear()
  // Draw from far to near so the closest road strips stay in front.
  for (let index = edges.length - 2; index >= 0; index--) {
    const near = edges[index]
    const far = edges[index + 1]
    const offset = trackOffset(near.distance)
    strip(graphics, near, far, -ROAD_SHOULDER, -1, 0x56514a)
    strip(graphics, near, far, 1, ROAD_SHOULDER, 0x56514a)
    strip(graphics, near, far, -1, 1, 0x383b42, textured ? 0.38 : 1)
    strip(graphics, near, far, -1, -0.981, 0xc4c7c7)
    strip(graphics, near, far, 0.981, 1, 0xc4c7c7)

    // Use the same checkpoint and finish positions as the lap rules.
    if (offset === 0) {
      drawFinish(graphics, near, far)
    } else if (GATES.includes(offset)) {
      strip(graphics, near, far, -1, 1, 0x62d8ff, 0.55)
    } else if (offset % 30 < 10) {
      strip(graphics, near, far, -0.018, 0.018, 0xd7e2f1)
    }
  }
}
