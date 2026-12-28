import { CrashEffects } from './crashEffects'
import { createOpponents, movePlayer, START, START_CLOCK, stepRaceClock, updateFinishOrder, type Controls } from './race'
import { planOpponents, resolveTraffic } from './traffic'

export const IDLE_GRACE_MS = 10_000
export const RACE_CUTOFF_MS = 90_000
const CONTACT_MS = 650

// Race rules without any drawing, so they can be unit tested.
export class RaceSimulation {
  player = START
  opponents = createOpponents()
  finishOrder: number[] = []
  clock = START_CLOCK
  playerFinishMs: number | null = null
  ended = false
  readonly crash = new CrashEffects()
  private contactMs = 0
  private idleSinceMs: number | undefined

  get collision() {
    return this.contactMs > 0
  }

  advance(controls: Controls, delta: number) {
    if (this.ended) return false

    const elapsed = Math.min(delta, RACE_CUTOFF_MS - this.clock.raceMs)
    const seconds = elapsed / 1000
    this.contactMs = Math.max(0, this.contactMs - elapsed)
    this.crash.advance(elapsed)

    const before = [this.player, ...this.opponents]
    const playerRacing = this.playerFinishMs === null
    const proposedPlayer = playerRacing
      ? this.crash.recover(0, this.player, movePlayer(this.player, controls, seconds), seconds)
      : this.player
    const planned = planOpponents(this.opponents, playerRacing ? this.player : null, seconds)
      .map((car, index) => car.laps ? car : this.crash.recover(index + 1, this.opponents[index], car, seconds))
    const { cars, impacts, travelFractions } = resolveTraffic(before, [proposedPlayer, ...planned])
    this.player = cars[0]
    this.opponents = planned.map(({ targetLane }, index) => ({ ...cars[index + 1], targetLane }))

    const hit = this.crash.record(impacts, cars)
    if (hit) this.contactMs = CONTACT_MS
    if (cars.some((car, index) => car.laps !== before[index].laps)) {
      this.finishOrder = updateFinishOrder(before, cars, this.finishOrder, travelFractions)
    }

    const playerClock = playerRacing
      ? stepRaceClock(this.clock, before[0], this.player, elapsed, travelFractions[0])
      : this.clock
    if (playerRacing && this.player.laps === 1) this.playerFinishMs = playerClock.raceMs

    let raceMs = this.clock.raceMs + elapsed
    if (this.finishOrder.length === cars.length) {
      // The race clock stops at the last valid crossing. Each player's result
      // still uses their own crossing time.
      const last = this.finishOrder[cars.length - 1]
      raceMs = stepRaceClock(this.clock, before[last], cars[last], elapsed, travelFractions[last]).raceMs
      this.ended = true
    } else if (playerRacing && this.opponents.every(car => car.laps === 1) && this.player.speed === 0) {
      this.idleSinceMs ??= raceMs
      const idleDeadline = this.idleSinceMs + IDLE_GRACE_MS
      if (raceMs >= idleDeadline) {
        raceMs = idleDeadline
        this.ended = true
      }
    } else {
      this.idleSinceMs = undefined
    }

    this.ended ||= raceMs >= RACE_CUTOFF_MS
    // The time limit for standing still can pass between two frames.
    const idleOverrun = this.playerFinishMs === null ? this.clock.raceMs + elapsed - raceMs : 0
    this.clock = { raceMs, lapMs: playerClock.lapMs - idleOverrun }
    return hit
  }
}
