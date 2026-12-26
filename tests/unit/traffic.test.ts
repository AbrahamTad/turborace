import { expect, test } from 'vitest'
import { CrashEffects } from '../../src/game/crashEffects'
import { CAR_LENGTH, createOpponents, LANE_CENTRES, START } from '../../src/game/race'
import { planOpponents, resolveTraffic } from '../../src/game/traffic'

test('AI moves into a clear lane and passes a slower car', () => {
  const [grid] = createOpponents()
  let opponent = { ...grid, distance: 105, lateral: 0, targetLane: 1, speed: 32 }
  let slower = { ...START, distance: 126, lateral: 0, speed: 12 }

  expect(planOpponents([opponent], slower, 0.05)[0].targetLane).toBe(0)
  for (let frame = 0; frame < 60; frame++) {
    const next = planOpponents([opponent], slower, 0.05)[0]
    const resolved = resolveTraffic([opponent, slower], [
      next, { ...slower, targetLane: 1, distance: slower.distance + slower.speed * 0.05 },
    ])
    expect(resolved.impacts).toHaveLength(0)
    opponent = resolved.cars[0]
    slower = resolved.cars[1]
  }
  expect(opponent.lateral).toBeCloseTo(LANE_CENTRES[0])
  expect(opponent.distance).toBeGreaterThan(slower.distance + CAR_LENGTH)
})

test('AI slows down when both passing lanes are occupied', () => {
  const [behind, left, right] = createOpponents()
  const main = { ...behind, distance: 100, lateral: 0, targetLane: 1, speed: 38 }
  const planned = planOpponents([
    main,
    { ...left, distance: 100, lateral: LANE_CENTRES[0], targetLane: 0, speed: 38 },
    { ...right, distance: 100, lateral: LANE_CENTRES[2], targetLane: 2, speed: 38 },
  ], { ...START, distance: 110, speed: 15 }, 0.05)
  expect(planned[0].targetLane).toBe(1)
  expect(planned[0].speed).toBeLessThan(main.speed)
})

test('swept collisions stop a fast car at the bumper across the loop boundary', () => {
  const rear = { ...START, distance: 894, speed: 60 }
  const front = { ...START, distance: 1, speed: 15 }
  const other = { ...START, distance: 888, lateral: LANE_CENTRES[0] }
  const { cars, impacts, travelFractions } = resolveTraffic([rear, front, other], [
    { ...rear, distance: 906 }, { ...front, distance: 2 }, { ...other, distance: 890 },
  ])
  expect(impacts).toMatchObject([{ first: 0, second: 1, sideways: false }])
  expect(cars[1].distance + 900 - cars[0].distance).toBeCloseTo(CAR_LENGTH)
  expect(cars[0].speed).toBeLessThan(front.speed)
  expect(travelFractions[0]).toBeLessThan(1)
  expect(cars[2].distance).toBe(890)
  expect(travelFractions[2]).toBe(1)
})

test('side impact rebounds, suppresses new contact until separation, and restores normal steering', () => {
  const first = { ...START, distance: 50, speed: 30 }
  const second = { ...first, lateral: 3.2 }
  const intended = { ...first, distance: 51, lateral: 1.1, lateralSpeed: 6 }
  const { cars, impacts } = resolveTraffic([first, second], [intended, { ...second, distance: 51 }])
  expect(impacts).toMatchObject([{ first: 0, second: 1, sideways: true }])
  expect(cars[0].speed).toBeLessThan(first.speed)

  const crash = new CrashEffects()
  expect(crash.record(impacts, cars)).toBe(true)
  expect(crash.record(impacts, cars)).toBe(false)
  expect(crash.recover(0, cars[0], intended, 0.05).lateral).toBeLessThan(cars[0].lateral)
  crash.advance(80)
  expect(crash.pose(0, false).angle).not.toBe(0)
  expect(crash.pose(0, true)).toEqual({ x: 0, y: 0, angle: 0 })
  crash.advance(460)
  expect(crash.recover(0, cars[0], intended, 0.05)).toEqual(intended)
  expect(crash.pose(0, false)).toEqual({ x: 0, y: 0, angle: 0 })
  crash.record([], [first, { ...second, distance: 70 }])
  expect(crash.record(impacts, cars)).toBe(true)
  crash.reset()
  expect(crash.recover(0, cars[0], intended, 0.05)).toEqual(intended)
})
