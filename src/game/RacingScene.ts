import Phaser from 'phaser'
import { useGameStore } from '../gameStore'
import { CrashEffects } from './crashEffects'
import {
  createOpponents, isOffRoad, movePlayer, OPPONENTS, rankRacers, START, START_CLOCK,
  stepRaceClock, updateFinishOrder, type DrivingAction, type RaceState,
} from './race'
import {
  createCarShadow, createOpponentView, createScenery, placeCar, PLAYER_CAR, preloadRaceImages, prepareRaceImages,
} from './raceImages'
import { CAR_Y, drawBackdrop, drawRoad, playerRoadX, projectRoad, VIEW_HEIGHT } from './road'
import { createGround, createRoadsideProps, drawRoadside, preloadRoadside } from './roadside'
import { planOpponents, resolveTraffic } from './traffic'

const CONTACT_MS = 650

// The scene reads input, updates the race state and draws the result.
export class RacingScene extends Phaser.Scene {
  private readonly onReady: () => void
  private readonly heldControls: ReadonlySet<DrivingAction>
  private state = START
  private opponents = createOpponents()
  private raceStarted = false
  private finishOrder: number[] = []
  private clock = START_CLOCK
  private hudRefreshMs = 0
  private raceVersion = 0
  private contactMs = 0
  private readonly crash = new CrashEffects()
  private readonly motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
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

  constructor(heldControls: ReadonlySet<DrivingAction>, onReady: () => void) {
    super('Race')
    this.heldControls = heldControls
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
    this.crash.reset()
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

  // Read the held controls every frame and pass the elapsed time in seconds.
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
      this.crash.advance(delta)
      this.advanceTraffic(null, seconds)
    }
    if (phase !== 'running') return

    const previous = this.state
    const keys = this.cursors
    const held = this.heldControls
    const accelerate = held.has('accelerate') || !!keys?.up.isDown
    this.raceStarted ||= accelerate
    if (!this.raceStarted) return

    this.contactMs = Math.max(0, this.contactMs - delta)
    this.crash.advance(delta)
    const proposed = movePlayer(previous, {
      accelerate,
      brake: held.has('brake') || !!keys?.down.isDown,
      // Steering is -1 for left, 1 for right and 0 when both or neither are held.
      steer: Number(held.has('right') || !!keys?.right.isDown) - Number(held.has('left') || !!keys?.left.isDown),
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
      .map((car, index) => this.crash.recover(index + 1, this.opponents[index], car, seconds))
    const { cars, impacts, travelFractions } = player
      ? resolveTraffic<RaceState>(before, [this.crash.recover(0, this.state, player, seconds), ...planned])
      : resolveTraffic<RaceState>(this.opponents, planned)
    if (player) this.state = cars[0]
    const opponentCars = player ? cars.slice(1) : cars
    this.opponents = planned.map(({ targetLane }, index) => ({ ...opponentCars[index], targetLane }))

    if (player && this.crash.record(impacts, cars)) this.contactMs = CONTACT_MS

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
    const reducedMotion = this.motionPreference.matches
    this.drawOpponents(road, this.opponents, index => this.crash.pose(index, reducedMotion))
    const carX = playerRoadX(road, lateral)
    placeCar(this.car, this.carShadow, carX, CAR_Y, 1, lateralSpeed * 0.005, this.crash.pose(0, reducedMotion))
    this.crash.draw(this.sparks, road, reducedMotion)
    this.crash.camera(this.cameras.main, reducedMotion)
  }
}
