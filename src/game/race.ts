export const TRACK_LENGTH = 900
export const ROAD_HALF_WIDTH = 6.5
export const CHECKPOINTS = [200, 440, 680]
export const GATES = [0, ...CHECKPOINTS]

const MAX_SPEED = 62
const OFF_ROAD_SPEED = 17
const CURVES = [
  { start: 62, end: 252, strength: 0.0038 },
  { start: 270, end: 442, strength: -0.0034 },
  { start: 460, end: 650, strength: 0.0037 },
  { start: 665, end: 838, strength: -0.0032 },
]

interface Position {
  distance: number
  lateral: number
}

interface LapProgress {
  checkpoints: number
  laps: number
}

export interface RaceState extends Position, LapProgress {
  speed: number
  lateralSpeed: number
}

interface Controls {
  accelerate: boolean
  brake: boolean
  steer: number
}

export const START: RaceState = {
  distance: -12,
  lateral: 0,
  speed: 0,
  lateralSpeed: 0,
  checkpoints: 0,
  laps: 0,
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

export function trackOffset(distance: number) {
  return ((distance % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH
}

export function curvatureAt(distance: number) {
  const offset = trackOffset(distance)
  const curve = CURVES.find(({ start, end }) => offset >= start && offset < end)
  if (!curve) return 0

  const progress = (offset - curve.start) / (curve.end - curve.start)
  return curve.strength * Math.sin(Math.PI * progress) ** 2
}

export function isOffRoad(lateral: number) {
  return Math.abs(lateral) > ROAD_HALF_WIDTH
}

export function advanceLap(progress: LapProgress, from: Position, to: Position): LapProgress {
  if (to.distance <= from.distance) return progress

  let { checkpoints, laps } = progress
  const firstLoop = Math.floor(from.distance / TRACK_LENGTH)
  const lastLoop = Math.floor(to.distance / TRACK_LENGTH)

  for (let loop = firstLoop; loop <= lastLoop; loop++) {
    for (const [index, gate] of GATES.entries()) {
      const distance = loop * TRACK_LENGTH + gate
      if (distance <= from.distance || distance > to.distance) continue

      // Check the car's lateral position at the gate, even when a step crosses it.
      const fraction = (distance - from.distance) / (to.distance - from.distance)
      const onRoad = !isOffRoad(from.lateral + (to.lateral - from.lateral) * fraction)
      if (index === 0) {
        if (onRoad && checkpoints === CHECKPOINTS.length) laps++
        checkpoints = 0
      } else if (onRoad && index === checkpoints + 1) {
        checkpoints++
      }
    }
  }

  return { checkpoints, laps }
}

export function stepRace(state: RaceState, controls: Controls, seconds: number): RaceState {
  const elapsed = clamp(seconds, 0, 0.05)
  const acceleration = controls.brake ? -40 : controls.accelerate ? 24 : -9
  let speed = clamp(state.speed + acceleration * elapsed, 0, MAX_SPEED)
  if (isOffRoad(state.lateral)) {
    speed = Math.min(speed, Math.max(OFF_ROAD_SPEED, state.speed - 38 * elapsed))
  }

  const steering = controls.steer * 8
  const drift = curvatureAt(state.distance) * speed * 14
  const targetLateralSpeed = (steering - drift) * speed / MAX_SPEED
  const lateralSpeed = state.lateralSpeed
    + (targetLateralSpeed - state.lateralSpeed) * (1 - Math.exp(-9 * elapsed))
  const position = {
    distance: state.distance + (state.speed + speed) * 0.5 * elapsed,
    lateral: clamp(state.lateral + lateralSpeed * elapsed, -13, 13),
  }

  const { checkpoints, laps } = advanceLap(state, state, position)
  return { ...position, speed, lateralSpeed, checkpoints, laps }
}
