import { expect, test } from 'vitest'
import {
  advanceLap, CAR_ROAD_LIMIT, CHECKPOINTS, rankRacers, START, stepRace, stepRaceClock, updateFinishOrder,
} from '../../src/game/race'

const gas = { accelerate: true, brake: false, steer: 0 }
const position = (distance: number, lateral = 0) => ({ distance, lateral })
const noProgress = { laps: 0, checkpoints: 0 }

test('acceleration moves the car forward and respects top speed', () => {
  const first = stepRace(START, gas, 0.05)
  expect(first.speed).toBeCloseTo(1.2)
  expect(first.distance).toBeGreaterThan(START.distance)
  const fast = stepRace({ ...START, speed: 61.9 }, gas, 0.05)
  expect(fast.speed).toBe(62)
})

test('braking takes priority over acceleration and stops without reversing', () => {
  const brake = { ...gas, brake: true }
  expect(stepRace({ ...START, speed: 12 }, brake, 0.05).speed).toBeCloseTo(10)
  const stopped = stepRace({ ...START, speed: 1 }, brake, 0.05)
  expect(stopped.speed).toBe(0)
  expect(stepRace(stopped, brake, 0.05).distance).toBe(stopped.distance)
})

test('steering needs motion, works both ways, and stays within the road limit', () => {
  const steer = { ...gas, accelerate: false, steer: 1 }
  expect(stepRace(START, steer, 0.05).lateral).toBe(0)
  const moving = { ...START, speed: 50 }
  const right = stepRace(moving, steer, 0.05)
  const left = stepRace(moving, { ...steer, steer: -1 }, 0.05)
  expect(right.lateral).toBeGreaterThan(0)
  expect(left.lateral).toBeCloseTo(-right.lateral)
  const edge = stepRace({ ...moving, lateral: CAR_ROAD_LIMIT }, steer, 0.05)
  expect(edge.lateral).toBe(CAR_ROAD_LIMIT)
  expect(edge.lateralSpeed).toBe(0)
})

test('only ordered forward checkpoints on the road count toward a lap', () => {
  let progress = advanceLap(noProgress, position(-12), position(1))
  expect(progress).toEqual(noProgress)
  expect(advanceLap(progress, position(439), position(441))).toEqual(noProgress)
  expect(advanceLap(progress, position(201), position(199))).toEqual(noProgress)
  expect(advanceLap(progress, position(199, 10), position(201, 5))).toEqual(noProgress)
  for (const [index, gate] of CHECKPOINTS.entries()) {
    progress = advanceLap(progress, position(gate - 1), position(gate + 1))
    expect(progress).toEqual({ laps: 0, checkpoints: index + 1 })
  }
  expect(advanceLap(progress, position(899), position(901))).toEqual({ laps: 1, checkpoints: 0 })
  expect(advanceLap(progress, position(899, 8), position(901, 8))).toEqual(noProgress)
  expect(advanceLap({ laps: 0, checkpoints: 2 }, position(899), position(901))).toEqual(noProgress)
})

test('invalid attempts reset lap time and valid finishes stop the clock at the crossing', () => {
  const before = { ...START, distance: 899 }
  const clock = { raceMs: 20000, lapMs: 10000 }
  const invalid = { ...before, distance: 901 }
  expect(stepRaceClock(clock, before, invalid, 20)).toEqual({ raceMs: 20020, lapMs: 10 })
  expect(stepRaceClock(clock, before, { ...invalid, laps: 1 }, 20, 0.5))
    .toEqual({ raceMs: 20005, lapMs: 10005 })
})

test('same-frame finishes are ranked by crossing time and recorded once', () => {
  const before = [{ ...START, distance: 899 }, { ...START, distance: 898 }, START]
  const after = [{ ...before[0], distance: 901, laps: 1 }, { ...before[1], distance: 903, laps: 1 }, START]
  const order = updateFinishOrder(before, after, [])
  expect(order).toEqual([1, 0])
  expect(updateFinishOrder(before, after, order)).toEqual(order)
  expect(rankRacers(after, order)).toEqual([
    { racer: 1, finished: true }, { racer: 0, finished: true }, { racer: 2, finished: false },
  ])
})
