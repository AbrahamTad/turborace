import { expect, test } from 'vitest'
import { CHECKPOINTS, TRACK_LENGTH } from '../../src/game/race'
import { IDLE_GRACE_MS, RACE_CUTOFF_MS, RaceSimulation } from '../../src/game/raceSimulation'

const stepMs = 20
const idle = { accelerate: false, brake: false, steer: 0 }
const gas = { ...idle, accelerate: true }

function advanceUntil(race: RaceSimulation, condition: () => boolean, controls = idle) {
  for (let frame = 0; frame < RACE_CUTOFF_MS / stepMs && !condition(); frame++) {
    if (race.ended) break
    race.advance(controls, stepMs)
  }
  expect(condition()).toBe(true)
}

function advanceFor(race: RaceSimulation, ms: number) {
  for (let elapsed = 0; elapsed < ms; elapsed += stepMs) race.advance(idle, stepMs)
}

test('the clock and opponents start from the grid with no player input', () => {
  const race = new RaceSimulation()
  const grid = race.opponents.map(car => car.distance)
  race.advance(idle, stepMs)
  expect(race.clock.raceMs).toBe(stepMs)
  expect(race.player.speed).toBe(0)
  expect(race.opponents.every((car, index) => car.distance > grid[index])).toBe(true)
})

test('AI cross all checkpoints and finish in order before an idle player gets a DNF', () => {
  const race = new RaceSimulation()
  const highestCheckpoint = [0, 0, 0]
  advanceUntil(race, () => {
    race.opponents.forEach((car, index) => {
      highestCheckpoint[index] = Math.max(highestCheckpoint[index], car.checkpoints)
    })
    return race.finishOrder.length === 3
  })
  expect(highestCheckpoint).toEqual(Array(3).fill(CHECKPOINTS.length))
  expect(race.opponents.every(car => car.laps === 1)).toBe(true)
  expect(new Set(race.finishOrder)).toEqual(new Set([1, 2, 3]))
  const order = [...race.finishOrder]
  const allAiFinishedMs = race.clock.raceMs
  advanceFor(race, IDLE_GRACE_MS - stepMs)
  expect(race.ended).toBe(false)
  race.advance(idle, stepMs)
  expect(race.ended).toBe(true)
  expect(race.clock.raceMs).toBe(allAiFinishedMs + IDLE_GRACE_MS)
  expect(race.playerFinishMs).toBeNull()
  expect(race.finishOrder).toEqual(order)
  race.advance(gas, stepMs)
  expect(race.clock.raceMs).toBe(allAiFinishedMs + IDLE_GRACE_MS)
})

test('stopping after a checkpoint still leads to a DNF after the last AI finishes', () => {
  const race = new RaceSimulation()
  advanceUntil(race, () => race.player.checkpoints === 2, gas)
  advanceUntil(race, () => race.player.speed === 0, { ...idle, brake: true })
  expect(race.player.checkpoints).toBe(2)
  advanceUntil(race, () => race.ended)
  expect(race.finishOrder).toHaveLength(3)
  expect(race.playerFinishMs).toBeNull()
})

test('an active player can finish fourth beyond the idle grace deadline', () => {
  const race = new RaceSimulation()
  advanceUntil(race, () => race.finishOrder.length === 3)
  const idleDeadline = race.clock.raceMs + IDLE_GRACE_MS
  advanceFor(race, 3_000)
  advanceUntil(race, () => race.ended, gas)
  expect(race.playerFinishMs).toBeGreaterThan(idleDeadline)
  expect(race.finishOrder[3]).toBe(0)
  expect(race.clock.raceMs).toBe(race.playerFinishMs)
})

test('a late race cutoff ends intermittent driving without awarding a finish', () => {
  const race = new RaceSimulation()
  for (let elapsed = 0; elapsed < RACE_CUTOFF_MS && !race.ended; elapsed += stepMs) {
    race.advance(elapsed % 2000 === 0 ? gas : idle, stepMs)
  }
  expect(race.ended).toBe(true)
  expect(race.clock.raceMs).toBe(RACE_CUTOFF_MS)
  expect(race.playerFinishMs).toBeNull()
  expect(race.finishOrder).toHaveLength(3)
})

test('a winner keeps the finish-line time while the AI complete the race', () => {
  const race = new RaceSimulation()
  race.clock = { raceMs: 16_000, lapMs: 16_000 }
  race.player = { ...race.player, distance: TRACK_LENGTH - 1, speed: 62, checkpoints: CHECKPOINTS.length }
  race.opponents = race.opponents.map((car, index) => ({
    ...car, distance: 790 + index * 30, speed: 35, checkpoints: CHECKPOINTS.length,
  }))
  advanceUntil(race, () => race.playerFinishMs !== null, gas)
  expect(race.finishOrder[0]).toBe(0)
  expect(race.ended).toBe(false)
  const finishTime = race.playerFinishMs
  const lapTime = race.clock.lapMs
  advanceUntil(race, () => race.ended)
  expect(race.finishOrder).toHaveLength(4)
  expect(race.playerFinishMs).toBe(finishTime)
  expect(race.clock.lapMs).toBe(lapTime)
  expect(race.clock.raceMs).toBeGreaterThan(finishTime!)
})

test('a valid crossing in the cutoff frame counts while remaining cars stay unfinished', () => {
  const race = new RaceSimulation()
  race.clock = { raceMs: RACE_CUTOFF_MS - stepMs, lapMs: RACE_CUTOFF_MS - stepMs }
  race.player = { ...race.player, distance: TRACK_LENGTH - 1, speed: 62, checkpoints: CHECKPOINTS.length }
  race.opponents = race.opponents.map((car, index) => ({ ...car, distance: 500 + index * 30 }))
  race.advance(gas, stepMs * 2)
  expect(race.ended).toBe(true)
  expect(race.finishOrder).toEqual([0])
  expect(race.playerFinishMs).toBeLessThan(RACE_CUTOFF_MS)
  expect(race.clock.raceMs).toBe(RACE_CUTOFF_MS)
})
