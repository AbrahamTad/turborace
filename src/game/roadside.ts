import type Phaser from 'phaser'
import { HORIZON, ROAD_SHOULDER, VIEW_HEIGHT, VIEW_WIDTH, type RoadEdge } from './road'

const SCALE = 2
const HEIGHT = (VIEW_HEIGHT - HORIZON) / SCALE
const SIDE_WIDTH = 384
const ASPHALT_LENGTH = 9

type PhotoEdge = readonly [y: number, left: number, right: number]

export function prepareAsphalt(photo: HTMLImageElement) {
  const tile = document.createElement('canvas')
  tile.width = 600
  tile.height = 256
  const context = tile.getContext('2d')!
  // Mirror an unmarked patch of pavement so the repeating texture has no seam.
  context.drawImage(photo, 850, 700, 600, 160, 0, 0, tile.width, tile.height / 2)
  context.translate(0, tile.height)
  context.scale(1, -1)
  context.drawImage(tile, 0, 0, tile.width, tile.height / 2, 0, 0, tile.width, tile.height / 2)
  return tile
}

export function prepareRoadside(photo: HTMLImageElement, edges: readonly PhotoEdge[]) {
  const terrain = document.createElement('canvas')
  terrain.width = SIDE_WIDTH * 2
  terrain.height = HEIGHT
  const context = terrain.getContext('2d')!
  const firstY = edges[0][0]
  const lastY = edges[edges.length - 1][0]
  let segment = 0

  // Keep the rock, trees and railings outside the photographed asphalt.
  for (let row = 0; row < HEIGHT; row++) {
    const y = firstY + (lastY - firstY) * row / (HEIGHT - 1)
    while (y > edges[segment + 1][0]) segment++
    const [startY, startLeft, startRight] = edges[segment]
    const [endY, endLeft, endRight] = edges[segment + 1]
    const progress = (y - startY) / (endY - startY)
    const left = startLeft + (endLeft - startLeft) * progress
    const right = startRight + (endRight - startRight) * progress
    context.drawImage(photo, 0, y, left, 1, 0, row, SIDE_WIDTH, 1)
    context.drawImage(photo, right, y, photo.naturalWidth - right, 1, SIDE_WIDTH, row, SIDE_WIDTH, 1)
  }
  return terrain
}

export function createRoadside(scene: Phaser.Scene, asphalt: HTMLCanvasElement | undefined) {
  const width = VIEW_WIDTH / SCALE
  const texture = scene.textures.createCanvas('roadside-display', width, HEIGHT)!
  const context = texture.context
  scene.add.image(0, HORIZON, texture.key).setOrigin(0).setScale(SCALE)
  scene.events.once('shutdown', () => scene.textures.remove(texture.key))

  function drawSides(photo: HTMLCanvasElement, row: number, left: number, right: number, alpha: number) {
    context.globalAlpha = alpha
    if (left > 0) context.drawImage(photo, 0, row, SIDE_WIDTH, 1, 0, row, left, 1)
    if (right < width) context.drawImage(photo, SIDE_WIDTH, row, SIDE_WIDTH, 1, right, row, width - right, 1)
  }

  return (edges: RoadEdge[], base?: HTMLCanvasElement, turn?: HTMLCanvasElement, blend = 0) => {
    context.fillStyle = '#393834'
    context.fillRect(0, 0, width, HEIGHT)
    let index = edges.length - 1

    // Fit each photo strip outside the same road edges used to draw the track.
    for (let row = 0; row < HEIGHT; row++) {
      const y = HORIZON + (row + 0.5) * SCALE
      while (index > 1 && y > edges[index - 1].y) index--
      const far = edges[index]
      const near = edges[index - 1]
      const progress = Math.max(0, Math.min(1, (y - far.y) / (near.y - far.y)))
      const center = far.x + (near.x - far.x) * progress
      const halfWidth = far.halfWidth + (near.halfWidth - far.halfWidth) * progress
      const left = Math.min(width, (center - halfWidth * ROAD_SHOULDER) / SCALE + 1)
      const right = Math.max(0, (center + halfWidth * ROAD_SHOULDER) / SCALE - 1)

      if (base && blend < 1) drawSides(base, row, left, right, 1)
      if (turn && blend > 0) drawSides(turn, row, left, right, base ? blend : 1)
      if (asphalt) {
        // Use track distance so the asphalt moves with the road markings.
        const distance = far.distance + (near.distance - far.distance) * progress
        const tileOffset = distance / ASPHALT_LENGTH - Math.floor(distance / ASPHALT_LENGTH)
        const sourceY = (1 - tileOffset) * (asphalt.height - 1)
        context.globalAlpha = 1
        context.drawImage(asphalt, 0, sourceY, asphalt.width, 1,
          (center - halfWidth) / SCALE - 1, row, halfWidth * 2 / SCALE + 2, 1)
      }
    }
    context.globalAlpha = 1
    texture.refresh()
  }
}
