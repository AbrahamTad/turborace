import type Phaser from 'phaser'
import { CHECKPOINTS, curvatureAt, LANE_CENTRES, LANE_WIDTH, ROAD_HALF_WIDTH, trackOffset, type RaceState } from './race'

export const VIEW_WIDTH = 960
export const VIEW_HEIGHT = 540
export const CAR_Y = 440

export const HORIZON = 190
export const GUARDRAIL_OFFSET = 1.28
const ROAD_SHOULDER = 1.055
export const CAMERA_LAG = 10
export const CAMERA_LATERAL = 0.76
export const FOCAL_LENGTH = 490
export const CAMERA_HEIGHT = (CAR_Y - HORIZON) * CAMERA_LAG / FOCAL_LENGTH
const SEGMENT_LENGTH = 5
const DRAW_SEGMENTS = 46
const LANE_DIVIDERS = [-LANE_WIDTH / 2, LANE_WIDTH / 2].map(position => position / ROAD_HALF_WIDTH)

export interface RoadEdge {
  distance: number
  x: number
  y: number
  halfWidth: number
  scale: number
}

// Draw a fallback sky in case a scenery image fails to load.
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

function betweenEdges(near: RoadEdge, far: RoadEdge, fraction: number): RoadEdge {
  return {
    distance: near.distance + (far.distance - near.distance) * fraction,
    x: near.x + (far.x - near.x) * fraction,
    y: near.y + (far.y - near.y) * fraction,
    halfWidth: near.halfWidth + (far.halfWidth - near.halfWidth) * fraction,
    scale: near.scale + (far.scale - near.scale) * fraction,
  }
}

function drawFinish(graphics: Phaser.GameObjects.Graphics, near: RoadEdge, far: RoadEdge, alpha: number) {
  const middle = betweenEdges(near, far, 0.5)
  for (let tile = 0; tile < 10; tile++) {
    const left = -1 + tile * 0.2
    const right = left + 0.2
    strip(graphics, near, middle, left, right, tile % 2 ? 0x202239 : 0xe9f1fb, alpha)
    strip(graphics, middle, far, left, right, tile % 2 ? 0xe9f1fb : 0x202239, alpha)
  }
}

export function projectRoad(state: RaceState) {
  const camera = state.distance - CAMERA_LAG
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
      x: VIEW_WIDTH / 2 + (center - state.lateral * CAMERA_LATERAL) * scale,
      y: HORIZON + CAMERA_HEIGHT * scale,
      halfWidth: ROAD_HALF_WIDTH * scale,
      scale,
    })
  }
  return edges
}

// Use the projected road at wheel height to place the car and its shadow.
export function playerRoadX(edges: RoadEdge[], lateral: number) {
  const index = edges.findIndex(edge => edge.y <= CAR_Y)
  const near = edges[index - 1]
  const far = edges[index]
  const contact = betweenEdges(near, far, (near.y - CAR_Y) / (near.y - far.y))
  return contact.x + lateral * contact.scale
}

export function projectOpponent(edges: RoadEdge[], distance: number, lateral: number) {
  // Find this car on the visible stretch, including across the lap line.
  const first = edges[0].distance
  const visibleDistance = first + trackOffset(distance - first)
  const index = edges.findIndex(edge => edge.distance >= visibleDistance)
  if (index < 0) return null

  const far = edges[index]
  const near = edges[Math.max(0, index - 1)]
  const scale = FOCAL_LENGTH / (visibleDistance - far.distance + FOCAL_LENGTH / far.scale)
  // Interpolate at the wheel height so the tires stay on the road strip.
  const fraction = near === far ? 0 : (near.scale - scale) / (near.scale - far.scale)
  const contact = betweenEdges(near, far, fraction)
  return {
    x: contact.x + lateral * contact.scale,
    y: contact.y,
    size: contact.scale * CAMERA_LAG / FOCAL_LENGTH,
    alpha: roadVisibility(contact),
  }
}

// Distant markings and rails fade into the landscape near the horizon.
export function roadVisibility(edge: RoadEdge) {
  const fade = Math.max(0, Math.min(1, (edge.scale - 2.15) / 1.6))
  return fade * fade * (3 - 2 * fade)
}

export function drawRoad(graphics: Phaser.GameObjects.Graphics, edges: RoadEdge[]) {
  graphics.clear()
  // Draw from far to near so the closest road strips stay in front.
  for (let index = edges.length - 2; index >= 0; index--) {
    const near = edges[index]
    const far = edges[index + 1]
    const offset = trackOffset(near.distance)
    const alpha = roadVisibility(near)
    // Let the distant asphalt pick up a little light from the sky.
    const grain = Math.sin(offset * 0.37) * 1.3
    const shade = Math.round(53 + grain + 10 * Math.max(0, 1 - (near.y - HORIZON) / 150))
    const asphalt = ((shade - 2) << 16) | (shade << 8) | (shade + 5)
    strip(graphics, near, far, -GUARDRAIL_OFFSET, -ROAD_SHOULDER, 0x27292a, alpha * 0.38)
    strip(graphics, near, far, ROAD_SHOULDER, GUARDRAIL_OFFSET, 0x27292a, alpha * 0.38)
    strip(graphics, near, far, -ROAD_SHOULDER, -1, 0x777269, alpha * 0.7)
    strip(graphics, near, far, 1, ROAD_SHOULDER, 0x777269, alpha * 0.7)
    strip(graphics, near, far, -1, 1, asphalt, alpha)
    // Soft wheel wear breaks up the asphalt without bending the lane lines.
    for (const lane of LANE_CENTRES) {
      const centre = lane / ROAD_HALF_WIDTH
      strip(graphics, near, far, centre - 0.16, centre + 0.16, 0x22242a, alpha * 0.13)
    }
    strip(graphics, near, far, -1, -0.98, 0xc9c9c2, alpha)
    strip(graphics, near, far, 0.98, 1, 0xc9c9c2, alpha)

    // Use the same checkpoint and finish positions as the lap rules.
    if (offset === 0) {
      drawFinish(graphics, near, far, alpha)
    } else {
      if (offset % 15 < 5) {
        for (const line of LANE_DIVIDERS) {
          strip(graphics, near, far, line - 0.012, line + 0.012, 0xe7e6df, alpha)
        }
      }
      if (CHECKPOINTS.includes(offset)) {
        const end = betweenEdges(near, far, 0.12)
        strip(graphics, near, end, -0.93, -0.72, 0xd5bc8a, alpha)
        strip(graphics, near, end, 0.72, 0.93, 0xd5bc8a, alpha)
      }
    }
  }
}
