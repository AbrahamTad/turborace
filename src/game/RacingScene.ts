import Phaser from 'phaser'
import { useGameStore } from '../gameStore'
import {
  createOpponents, isOffRoad, movePlayer, OPPONENTS, rankRacers, START, START_CLOCK,
  stepRaceClock, updateFinishOrder, type RaceState,
} from './race'
import {
  createCarShadow, createOpponentView, createScenery, PLAYER_CAR, preloadRaceImages, prepareRaceImages,
} from './raceImages'
import { CAR_Y, drawBackdrop, drawRoad, playerRoadX, projectOpponent, projectRoad, VIEW_HEIGHT } from './road'
import { createGround, createRoadsideProps, drawRoadside, preloadRoadside } from './roadside'
import { planOpponents, resolveTraffic } from './traffic'

const CONTACT_MS = 650
const SPARK_MS = 180

// The scene reads input, updates the race state and draws the result.
export class RacingScene extends Phaser.Scene {
  private readonly onReady: () => void
  private state = START
  private opponents = createOpponents()
  private raceStarted = false
  private finishOrder: number[] = []
  private clock = START_CLOCK
  private hudRefreshMs = 0
  private raceVersion = 0
  private contactMs = 0
  private impact?: { distance: number; lateral: number; remainingMs: number }
  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys
  private road!: Phaser.GameObjects.Graphics
  private roadside!: Phaser.GameObjects.Graphics
  private carShadow!: Phaser.GameObjects.Image
  private car!: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics
  private sparks!: Phaser.GameObjects.Graphics
  private updateGround!: ReturnType<typeof createGround>
  private updateScenery!: ReturnType<typeof createScenery>
  private updateRoadsideProps!: ReturnType<typeof createRoadsideProps>
  private drawOpponents!: ReturnType<typeof createOpponentView>

  constructor(onReady: () => void) {
    super('Race')
    this.onReady = onReady
  }

  preload() {
    preloadRaceImages(this)
    preloadRoadside(this)
  }

  // Phaser calls create when the scene starts, before the first update.
  create() {
    this.resetGrid()
    const store = useGameStore.getState()
    store.restartRace()
    this.raceVersion = useGameStore.getState().raceVersion
    this.sound.mute = store.playerSettings?.sound_enabled === false
    const unsubscribe = useGameStore.subscribe((current, previous) => {
      if (current.playerSettings !== previous.playerSettings) {
        this.sound.mute = current.playerSettings?.sound_enabled === false
      }
      if (current.phase !== previous.phase || current.raceVersion !== previous.raceVersion) {
        this.input.keyboard?.resetKeys()
      }
      if (current.phase !== previous.phase) {
        if (current.phase === 'running') this.input.keyboard?.enableGlobalCapture()
        else this.input.keyboard?.disableGlobalCapture()
      }
      if (current.raceVersion !== previous.raceVersion && this.scene.isPaused()) this.scene.resume()
    })
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe)
    this.cursors = this.input.keyboard?.createCursorKeys()
    // Keep Space available for the browser to activate buttons.
    this.input.keyboard?.removeCapture('SPACE,SHIFT')
    this.input.keyboard?.disableGlobalCapture()
    prepareRaceImages(this)
    drawBackdrop(this.add.graphics())
    this.updateGround = createGround(this)
    this.updateScenery = createScenery(this)
    this.updateRoadsideProps = createRoadsideProps(this)
    this.road = this.add.graphics()
    this.roadside = this.add.graphics()
    this.drawOpponents = createOpponentView(this)
    this.carShadow = createCarShadow(this).setDepth(CAR_Y - 0.1)
    this.car = this.createCar().setDepth(CAR_Y)
    this.sparks = this.add.graphics().setDepth(VIEW_HEIGHT + 1)

    this.draw()
    this.onReady()
  }

  private resetGrid() {
    this.state = START
    this.opponents = createOpponents()
    this.raceStarted = false
    this.finishOrder = []
    this.clock = START_CLOCK
    this.hudRefreshMs = 0
    this.contactMs = 0
    this.impact = undefined
  }

  private createCar() {
    if (this.textures.exists(PLAYER_CAR)) {
      // Anchor the wheels to the road, above the PNG's transparent padding.
      const car = this.add.image(0, 0, PLAYER_CAR).setOrigin(0.5, 0.875)
      return car.setScale(148 / car.width)
    }

    // Keep the game playable if the car image fails to load.
    const car = this.add.graphics()
    car.fillStyle(0x182940).fillRoundedRect(-43, -30, 86, 35, 7)
    car.fillStyle(0x72b8d7).fillRoundedRect(-33, -40, 66, 27, 8)
    car.fillStyle(0x324764).fillRoundedRect(-24, -36, 48, 15, 4)
    car.fillStyle(0x141d2e).fillRect(-34, -16, 68, 13)
    car.fillStyle(0xf17693).fillRoundedRect(-35, -14, 20, 5, 2)
    car.fillStyle(0xf17693).fillRoundedRect(15, -14, 20, 5, 2)
    return car
  }

  // Read the held keys every frame and pass the elapsed time in seconds.
  update(_time: number, delta: number) {
    const { raceVersion, phase, collision, setProgress, setTelemetry, setPhase, setCollision } = useGameStore.getState()
    if (this.raceVersion !== raceVersion) {
      this.raceVersion = raceVersion
      this.resetGrid()
      this.draw()
      return
    }

    const seconds = delta / 1000
    // Let the remaining opponents finish while the player's result stays fixed.
    if (phase === 'finished' && this.finishOrder.length < OPPONENTS.length + 1) {
      this.advanceTraffic(null, seconds)
    }
    if (phase !== 'running') return

    const previous = this.state
    const keys = this.cursors
    const accelerate = keys?.up.isDown ?? false
    this.raceStarted ||= accelerate
    if (!this.raceStarted) return

    this.contactMs = Math.max(0, this.contactMs - delta)
    if (this.impact) this.impact.remainingMs = Math.max(0, this.impact.remainingMs - delta)
    const proposed = movePlayer(previous, {
      accelerate,
      brake: keys?.down.isDown ?? false,
      // Steering is -1 for left, 1 for right and 0 when both or neither are held.
      steer: Number(keys?.right.isDown ?? false) - Number(keys?.left.isDown ?? false),
    }, seconds)
    const travelFraction = this.advanceTraffic(proposed, seconds)
    if (collision !== (this.contactMs > 0)) setCollision(this.contactMs > 0)
    if (this.state.laps !== previous.laps || this.state.checkpoints !== previous.checkpoints) {
      setProgress(this.state)
    }
    this.clock = stepRaceClock(this.clock, previous, this.state, delta, travelFraction)

    // Publish the HUD ten times a second and immediately at the finish line.
    const finished = this.finishOrder.includes(0)
    this.hudRefreshMs += delta
    if (this.hudRefreshMs >= 100 || finished || this.contactMs === CONTACT_MS) {
      this.hudRefreshMs %= 100
      setTelemetry({
        ...this.clock,
        speedKph: Math.round(this.state.speed * 3.6),
        offRoad: isOffRoad(this.state.lateral),
      })
    }
    this.draw()
    if (finished) setPhase('finished')
  }

  private advanceTraffic(player: RaceState | null, seconds: number) {
    const before = [this.state, ...this.opponents]
    const planned = planOpponents(this.opponents, player ? this.state : null, seconds)
    const { cars, impacts, travelFractions } = player
      ? resolveTraffic<RaceState>(before, [player, ...planned])
      : resolveTraffic<RaceState>(this.opponents, planned)
    if (player) this.state = cars[0]
    const opponentCars = player ? cars.slice(1) : cars
    this.opponents = planned.map(({ targetLane }, index) => ({ ...opponentCars[index], targetLane }))

    if (player && impacts.length) {
      const contact = impacts.find(({ first }) => first === 0)
      if (contact) this.contactMs = CONTACT_MS
      this.impact = { ...(contact ?? impacts[0]), remainingMs: SPARK_MS }
    }

    const after = [this.state, ...this.opponents]
    if (after.some((state, index) => state.laps !== before[index].laps)) {
      this.finishOrder = updateFinishOrder(before, after, this.finishOrder, player ? travelFractions : [1, ...travelFractions])
    }
    useGameStore.getState().setStandings(rankRacers(after, this.finishOrder))
    return travelFractions[0]
  }

  private draw() {
    const { distance, lateral, lateralSpeed } = this.state
    const road = projectRoad(this.state)
    this.updateGround(distance, lateral)
    this.updateScenery(distance, lateral)
    this.updateRoadsideProps(road)
    drawRoad(this.road, road)
    drawRoadside(this.roadside, road)
    this.drawOpponents(road, this.opponents)
    const carX = playerRoadX(road, lateral)
    this.carShadow.setPosition(carX, CAR_Y - 2)
    this.car.setPosition(carX, CAR_Y)
    this.car.setRotation(lateralSpeed * 0.005)
    this.sparks.clear()
    if (!this.impact?.remainingMs) return
    const point = projectOpponent(road, this.impact.distance, this.impact.lateral)
    if (!point) return

    // Keep contact feedback at the impact point on the road.
    const radius = 12 * point.size
    const alpha = this.impact.remainingMs / SPARK_MS * point.alpha
    this.sparks.lineStyle(2, 0xffc56b, alpha)
    for (const [x, y] of [[-1, -0.5], [-0.5, -1], [0.5, -1], [1, -0.5]]) {
      this.sparks.lineBetween(point.x + x * radius * 0.4, point.y + y * radius * 0.4,
        point.x + x * radius, point.y + y * radius)
    }
  }
}
