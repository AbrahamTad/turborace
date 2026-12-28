import type Phaser from 'phaser'
import { CAR_ROAD_LIMIT, clamp, type RaceState } from './race'
import { projectOpponent, type RoadEdge } from './road'
import { carsAreClose, type Impact } from './traffic'

interface Reaction {
  age: number
  strength: number
  sideways: boolean
  direction: number
}

export interface CarPose {
  x: number
  y: number
  angle: number
}

const RECOVERY_MS = 540
const DUST_MS = 410
const SPARK_MS = 210
const REST: CarPose = { x: 0, y: 0, angle: 0 }

export class CrashEffects {
  private readonly contacts = new Map<number, Impact>()
  private readonly reactions: (Reaction | undefined)[] = []
  private bursts: (Impact & { age: number })[] = []

  reset() {
    this.contacts.clear()
    this.reactions.length = 0
    this.bursts = []
  }

  advance(delta: number) {
    this.reactions.forEach((reaction, index) => {
      if (!reaction) return
      reaction.age += delta
      if (reaction.age >= RECOVERY_MS) this.reactions[index] = undefined
    })
    for (const burst of this.bursts) burst.age += delta
    this.bursts = this.bursts.filter(({ age }) => age < DUST_MS)
  }

  record(impacts: Impact[], cars: RaceState[]) {
    // Count a long scrape as one contact until the cars separate.
    for (const [key, { first, second }] of this.contacts) {
      if (!carsAreClose(cars[first], cars[second])) this.contacts.delete(key)
    }

    let playerHit = false
    for (const impact of impacts) {
      const { first, second, strength, sideways, direction } = impact
      const key = first * cars.length + second
      if (this.contacts.has(key)) continue
      this.contacts.set(key, impact)
      this.reactions[first] = { age: 0, strength, sideways, direction: -direction }
      this.reactions[second] = { age: 0, strength, sideways, direction }
      this.bursts = [...this.bursts.slice(-3), { ...impact, age: 0 }]
      playerHit ||= first === 0
    }
    return playerHit
  }

  recover<T extends RaceState>(index: number, before: RaceState, proposed: T, seconds: number): T {
    const reaction = this.reactions[index]
    if (!reaction) return proposed

    const force = reaction.strength * (1 - reaction.age / RECOVERY_MS) ** 2
    const steering = 1 - force * 0.66
    const push = reaction.sideways ? reaction.direction * force * 5 : 0
    const steerStep = (proposed.lateral - before.lateral) * steering
    const recovering = reaction.sideways && reaction.age < 110 && steerStep * reaction.direction < 0
    // Collision checks run after this, so the push cannot move a car into another.
    return {
      ...proposed,
      lateral: clamp(before.lateral + (recovering ? 0 : steerStep)
        + push * Math.min(seconds, 0.05), -CAR_ROAD_LIMIT, CAR_ROAD_LIMIT),
      lateralSpeed: recovering ? 0 : proposed.lateralSpeed * steering,
    }
  }

  pose(index: number, reducedMotion: boolean): CarPose {
    const reaction = this.reactions[index]
    if (!reaction || reducedMotion) return REST

    const { age, direction, sideways, strength } = reaction
    const decay = strength * (1 - age / RECOVERY_MS) ** 2
    const jolt = Math.sin(age / 30)
    const wobble = Math.sin(age / 20) * decay
    return {
      x: (sideways ? 2.6 : 1.4) * wobble * direction,
      y: -(sideways ? 2 : 5.2) * direction * jolt * decay,
      angle: (sideways ? 0.14 : 0.105) * direction * jolt * decay,
    }
  }

  camera(camera: Phaser.Cameras.Scene2D.Camera, reducedMotion: boolean) {
    const reaction = this.reactions[0]
    const force = reaction && reaction.strength >= 0.62 && !reducedMotion
      ? reaction.strength * Math.max(0, 1 - reaction.age / 170) : 0
    const age = reaction?.age ?? 0
    camera.setZoom(1 + force * 0.022)
    camera.setScroll(Math.sin(age / 13) * force * 4, Math.sin(age / 18) * force * 2.5)
  }

  draw(graphics: Phaser.GameObjects.Graphics, road: RoadEdge[], reducedMotion: boolean) {
    graphics.clear()
    for (const burst of this.bursts) {
      const point = projectOpponent(road, burst.distance, burst.lateral)
      if (!point) continue
      const dustAge = burst.age / DUST_MS
      const size = point.size * (0.65 + burst.strength * 0.65)

      if (!reducedMotion) {
        graphics.fillStyle(0xc8c3b4, (1 - dustAge) * 0.32 * point.alpha)
        const spread = (5 + dustAge * 29) * size
        for (const offset of [-1, -0.5, 0, 0.5, 1]) {
          graphics.fillCircle(point.x + offset * spread, point.y - (4 + dustAge * 16) * size,
            (2 + (1 - Math.abs(offset)) * 2 + dustAge * 4) * size)
        }
      }

      const alpha = Math.max(0, 1 - burst.age / SPARK_MS) * point.alpha
      if (!alpha) continue
      const radius = (reducedMotion ? 9 : 11 + burst.age * 0.13) * size
      graphics.lineStyle(2, 0xffc464, alpha)
      for (const [x, y] of [[-1, -0.5], [-0.65, -1], [0, -1.2], [0.65, -1], [1, -0.5]]) {
        graphics.lineBetween(point.x + x * radius * 0.45, point.y + y * radius * 0.45,
          point.x + x * radius, point.y + y * radius)
      }
    }
  }
}
