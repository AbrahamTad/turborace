import {
  advanceLap, CAR_LENGTH, CAR_WIDTH, clamp, curvatureAt, LANE_CENTRES, OPPONENTS,
  TRACK_LENGTH, trackOffset, type OpponentState, type RaceState,
} from './race'

const EPSILON = 0.000001
const LANE_CHANGE_SECONDS = 1.6

// Use the nearest copy of each car on the loop.
function gapTo(from: number, to: number) {
  return trackOffset(to - from + TRACK_LENGTH / 2) - TRACK_LENGTH / 2
}

function laneIsClear(car: OpponentState, lane: number, traffic: RaceState[]) {
  return traffic.every(other => {
    const lateral = LANE_CENTRES[lane]
    const futureLateral = 'targetLane' in other && typeof other.targetLane === 'number'
      ? LANE_CENTRES[other.targetLane]
      : other.lateral + other.lateralSpeed * 0.45
    const left = Math.min(other.lateral, futureLateral)
    const right = Math.max(other.lateral, futureLateral)
    if (lateral < left - CAR_WIDTH || lateral > right + CAR_WIDTH) return true

    const gap = gapTo(car.distance, other.distance)
    const futureGap = gap + (other.speed - car.speed) * LANE_CHANGE_SECONDS
    return Math.min(gap, futureGap) >= CAR_LENGTH + 6
      || Math.max(gap, futureGap) <= -(CAR_LENGTH + 6)
  })
}

export function planOpponents(opponents: OpponentState[], player: RaceState | null, seconds: number) {
  const elapsed = clamp(seconds, 0, 0.05)
  const planned = [...opponents]

  return opponents.map((car, index) => {
    if (car.laps) return car
    // Earlier decisions reserve their destination for the rest of this frame.
    const traffic = planned.filter((other, otherIndex) => otherIndex !== index && !other.laps)
    const nearby: RaceState[] = player ? [...traffic, player] : traffic
    const curve = Math.abs(curvatureAt(car.distance))
    let targetSpeed = OPPONENTS[index].topSpeed * (1 - 0.14 * curve / 0.0038)
    let lane = car.targetLane
    const slowerAhead = nearby.some(other => {
      const gap = gapTo(car.distance, other.distance)
      return gap > 0 && gap < 18 + car.speed * 0.42
        && Math.abs(other.lateral - car.lateral) < CAR_WIDTH
        && other.speed + 3 < targetSpeed
    })
    if (slowerAhead && Math.abs(car.lateral - LANE_CENTRES[lane]) < 0.05) {
      lane = [lane - 1, lane + 1].find(next =>
        next >= 0 && next < LANE_CENTRES.length && laneIsClear(car, next, nearby)
      ) ?? lane
    }
    planned[index] = { ...car, targetLane: lane }

    const remaining = LANE_CENTRES[lane] - car.lateral
    const desiredLateralSpeed = clamp(remaining * 5, -3.4, 3.4)
    const eased = car.lateralSpeed + (desiredLateralSpeed - car.lateralSpeed) * (1 - Math.exp(-9 * elapsed))
    const lateralStep = remaining >= 0
      ? clamp(eased * elapsed, 0, remaining) : clamp(eased * elapsed, remaining, 0)
    const lateral = car.lateral + lateralStep

    for (const other of nearby) {
      const gap = gapTo(car.distance, other.distance)
      if (gap <= 0 || Math.min(Math.abs(other.lateral - car.lateral), Math.abs(other.lateral - lateral)) >= CAR_WIDTH) continue
      const safeGap = CAR_LENGTH + 3 + car.speed * 0.18
      targetSpeed = Math.min(targetSpeed, Math.max(0, other.speed + (gap - safeGap) * 2))
    }
    const speed = car.speed + clamp(targetSpeed - car.speed, -42 * elapsed, 16 * elapsed)
    return {
      ...car,
      targetLane: lane,
      lateral,
      lateralSpeed: lateralStep === remaining || !elapsed ? 0 : lateralStep / elapsed,
      speed,
      distance: car.distance + (car.speed + speed) * 0.5 * elapsed,
    }
  })
}

export interface Impact {
  first: number
  second: number
  distance: number
  lateral: number
  sideways: boolean
  direction: number
  strength: number
}

export function carsAreClose(first: RaceState, second: RaceState) {
  return Math.abs(gapTo(first.distance, second.distance)) < CAR_LENGTH + 0.9
    && Math.abs(first.lateral - second.lateral) < CAR_WIDTH + 0.55
}

function overlapTimes(gap: number, motion: number, size: number) {
  if (Math.abs(motion) < EPSILON) return Math.abs(gap) < size - EPSILON ? [-Infinity, Infinity] : null
  const first = (-size - gap) / motion
  const last = (size - gap) / motion
  return [Math.min(first, last), Math.max(first, last)]
}

type Movement = { distance: number; lateral: number }

function firstContact(first: RaceState, second: RaceState, a: Movement, b: Movement) {
  const forward = overlapTimes(gapTo(first.distance, second.distance), b.distance - a.distance, CAR_LENGTH)
  const sideways = overlapTimes(second.lateral - first.lateral, b.lateral - a.lateral, CAR_WIDTH)
  if (!forward || !sideways) return null

  const enter = Math.max(0, forward[0], sideways[0])
  const exit = Math.min(1, forward[1], sideways[1])
  return enter < exit - EPSILON ? { time: enter, sideways: sideways[0] > forward[0] } : null
}

export function resolveTraffic<T extends RaceState>(before: RaceState[], proposed: T[]) {
  const cars = proposed.map((car, index) => ({
    ...car, distance: before[index].distance, lateral: before[index].lateral,
  }))
  const movement = proposed.map((car, index) => ({
    distance: car.distance - before[index].distance, lateral: car.lateral - before[index].lateral,
  }))
  const impacts: Impact[] = []
  const travelFractions = cars.map(() => 1)
  const stopped = cars.map(() => false)
  let elapsed = 0

  // Sweep the full frame. Stop the cars at first contact, then move the others.
  while (true) {
    let time = Infinity
    let first = 0
    let second = 0
    let sideways = false
    for (let a = 0; a < cars.length; a++) {
      for (let b = a + 1; b < cars.length; b++) {
        if (before[a].laps || before[b].laps || (stopped[a] && stopped[b])) continue
        const contact = firstContact(cars[a], cars[b], movement[a], movement[b])
        if (contact && contact.time < time) {
          time = contact.time
          sideways = contact.sideways
          first = a
          second = b
        }
      }
    }
    const fraction = Math.min(1, Math.max(0, time - EPSILON))
    cars.forEach((car, index) => {
      car.distance += movement[index].distance * fraction
      car.lateral += movement[index].lateral * fraction
      movement[index].distance *= 1 - fraction
      movement[index].lateral *= 1 - fraction
    })
    elapsed += fraction * (1 - elapsed)
    if (time === Infinity) break

    const a = cars[first]
    const b = cars[second]
    const gap = gapTo(a.distance, b.distance)
    const direction = (sideways ? b.lateral - a.lateral : gap) < 0 ? -1 : 1
    // Measure the speed closing along the side or bumper that was hit.
    const closingSpeed = sideways ? Math.abs(a.lateralSpeed - b.lateralSpeed) : Math.abs(a.speed - b.speed)
    const strength = clamp(0.12 + closingSpeed / (sideways ? 10 : 42), 0.12, 1)
    impacts.push({
      first, second, sideways, direction, strength,
      distance: a.distance + gap / 2, lateral: (a.lateral + b.lateral) / 2,
    })
    if (sideways) {
      a.speed *= 1 - strength * 0.27
      b.speed *= 1 - strength * 0.27
    } else {
      const rear = direction > 0 ? a : b
      const front = direction > 0 ? b : a
      rear.speed = Math.min(rear.speed, front.speed) * (1 - strength * 0.2)
      front.speed *= 1 - strength * 0.12
    }
    for (const index of [first, second]) {
      stopped[index] = true
      travelFractions[index] = Math.min(travelFractions[index], elapsed)
      cars[index].lateralSpeed = 0
      movement[index] = { distance: 0, lateral: 0 }
    }
  }
  return {
    cars: cars.map((car, index) => ({ ...car, ...advanceLap(before[index], before[index], car) })),
    impacts,
    travelFractions,
  }
}
