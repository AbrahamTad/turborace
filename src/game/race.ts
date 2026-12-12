// Track length and checkpoint positions are measured in metres.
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

export interface RaceClock {
  raceMs: number
  lapMs: number
}

export const START_CLOCK: RaceClock = { raceMs: 0, lapMs: 0 }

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
  // Start just behind the finish line so it is visible before driving.
  distance: -12,
  lateral: 0,
  speed: 0,
  lateralSpeed: 0,
  checkpoints: 0,
  laps: 0,
}

export const OPPONENTS = [
  { name: 'Orange', distance: 0, lateral: -3.55, topSpeed: 43 },
  { name: 'Silver', distance: -5, lateral: 3.55, topSpeed: 49 },
  { name: 'Teal', distance: -2, lateral: 0.45, topSpeed: 54 },
]
export const RACER_NAMES = ['You', ...OPPONENTS.map(({ name }) => name)]

export interface RaceStanding {
  racer: number
  finished: boolean
}

export function createOpponents(): RaceState[] {
  return OPPONENTS.map(({ distance, lateral }) => ({ ...START, distance, lateral }))
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value))
}

// Find the position on the loop even when the total distance keeps growing.
export function trackOffset(distance: number) {
  return ((distance % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH
}

export function curvatureAt(distance: number) {
  const offset = trackOffset(distance)
  const curve = CURVES.find(({ start, end }) => offset >= start && offset < end)
  if (!curve) return 0

  // Build up the bend in the middle and ease back to straight at the end.
  const progress = (offset - curve.start) / (curve.end - curve.start)
  return curve.strength * Math.sin(Math.PI * progress) ** 2
}

// The car is off the road when its centre passes either edge.
export function isOffRoad(lateral: number) {
  return Math.abs(lateral) > ROAD_HALF_WIDTH
}

// Only forward crossings on the road can count toward a lap.
export function advanceLap(progress: LapProgress, from: Position, to: Position): LapProgress {
  if (to.distance <= from.distance) return progress

  let { checkpoints, laps } = progress
  const firstLoop = Math.floor(from.distance / TRACK_LENGTH)
  const lastLoop = Math.floor(to.distance / TRACK_LENGTH)

  for (let loop = firstLoop; loop <= lastLoop; loop++) {
    for (const [index, gate] of GATES.entries()) {
      const distance = loop * TRACK_LENGTH + gate
      if (distance <= from.distance || distance > to.distance) continue

      // Check where the car was at the gate between these two positions.
      const fraction = (distance - from.distance) / (to.distance - from.distance)
      const onRoad = !isOffRoad(from.lateral + (to.lateral - from.lateral) * fraction)
      if (index === 0) {
        // A lap needs every checkpoint in order. The finish starts a fresh count.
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
  // Limit each step to keep movement steady after a slow frame.
  const elapsed = clamp(seconds, 0, 0.05)
  const acceleration = controls.brake ? -40 : controls.accelerate ? 24 : -9
  let speed = clamp(state.speed + acceleration * elapsed, 0, MAX_SPEED)
  if (isOffRoad(state.lateral)) {
    // Slow down gradually to the off-road speed.
    speed = Math.min(speed, Math.max(OFF_ROAD_SPEED, state.speed - 38 * elapsed))
  }

  const steering = controls.steer * 8
  const drift = curvatureAt(state.distance) * speed * 14
  const targetLateralSpeed = (steering - drift) * speed / MAX_SPEED
  // Ease toward the new steering speed for smoother turns.
  const lateralSpeed = state.lateralSpeed
    + (targetLateralSpeed - state.lateralSpeed) * (1 - Math.exp(-9 * elapsed))
  const position = {
    distance: state.distance + (state.speed + speed) * 0.5 * elapsed,
    lateral: clamp(state.lateral + lateralSpeed * elapsed, -13, 13),
  }

  const { checkpoints, laps } = advanceLap(state, state, position)
  return { ...position, speed, lateralSpeed, checkpoints, laps }
}

export function stepOpponent(state: RaceState, topSpeed: number, seconds: number): RaceState {
  const elapsed = clamp(seconds, 0, 0.05)
  // The lane follows the road centre and the car eases off on bends.
  const curve = Math.abs(curvatureAt(state.distance))
  const targetSpeed = topSpeed * (1 - 0.14 * curve / 0.0038)
  const speed = state.speed + clamp(targetSpeed - state.speed, -18 * elapsed, 16 * elapsed)
  const position = {
    distance: state.distance + (state.speed + speed) * 0.5 * elapsed,
    lateral: state.lateral,
  }
  return { ...state, ...position, speed, ...advanceLap(state, state, position) }
}

function nextLapLine(distance: number) {
  return (Math.floor(distance / TRACK_LENGTH) + 1) * TRACK_LENGTH
}

function lineCrossingFraction(from: Position, to: Position) {
  return (nextLapLine(from.distance) - from.distance) / (to.distance - from.distance)
}

export function stepRaceClock(clock: RaceClock, from: RaceState, to: RaceState, deltaMs: number): RaceClock {
  const raceMs = clock.raceMs + deltaMs
  if (to.distance < TRACK_LENGTH || to.distance < nextLapLine(from.distance)) {
    return { raceMs, lapMs: clock.lapMs + deltaMs }
  }

  const beforeLine = deltaMs * lineCrossingFraction(from, to)
  // Keep the finish time at the line. An invalid lap starts a fresh attempt.
  if (to.laps > from.laps) return { raceMs: clock.raceMs + beforeLine, lapMs: clock.lapMs + beforeLine }
  return { raceMs, lapMs: deltaMs - beforeLine }
}

export function updateFinishOrder(before: RaceState[], after: RaceState[], finishOrder: number[]) {
  const crossings = after.flatMap((state, racer) => {
    const previous = before[racer]
    if (state.laps === previous.laps || finishOrder.includes(racer)) return []

    // Compare the crossing times when two cars finish in the same frame.
    return [{ racer, fraction: lineCrossingFraction(previous, state) }]
  })
  return [...finishOrder, ...crossings.sort((a, b) => a.fraction - b.fraction).map(({ racer }) => racer)]
}

export function rankRacers(states: RaceState[], finishOrder: number[]): RaceStanding[] {
  const onTrack = states.map((state, racer) => ({
    racer,
    checkpoints: state.checkpoints,
    distance: state.distance < 0 ? state.distance : trackOffset(state.distance),
  }))
    .filter(({ racer }) => !finishOrder.includes(racer))
    .sort((a, b) => b.checkpoints - a.checkpoints || b.distance - a.distance)

  return [
    ...finishOrder.map((racer) => ({ racer, finished: true })),
    ...onTrack.map(({ racer }) => ({ racer, finished: false })),
  ]
}
