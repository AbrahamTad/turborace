import Phaser from 'phaser'
import { useGameStore } from '../gameStore'
import {
  createOpponents, isOffRoad, OPPONENTS, rankRacers, START, START_CLOCK,
  stepOpponent, stepRace, stepRaceClock, updateFinishOrder,
} from './race'
import {
  createCarShadow, createOpponentView, createScenery, PLAYER_CAR, preloadRaceImages, prepareRaceImages,
} from './raceImages'
import { CAR_Y, drawBackdrop, drawRoad, playerRoadX, projectRoad } from './road'
import { createGround, createRoadsideProps, drawRoadside, preloadRoadside } from './roadside'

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
  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys
  private road!: Phaser.GameObjects.Graphics
  private roadside!: Phaser.GameObjects.Graphics
  private carShadow!: Phaser.GameObjects.Image
  private car!: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics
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
    const { raceVersion, phase, setProgress, setTelemetry, setPhase } = useGameStore.getState()
    if (this.raceVersion !== raceVersion) {
      this.raceVersion = raceVersion
      this.resetGrid()
      this.draw()
      return
    }

    const seconds = delta / 1000
    // Let the remaining opponents finish while the player's result stays fixed.
    if (phase === 'finished' && this.finishOrder.length < OPPONENTS.length + 1) {
      this.advanceOpponents(this.state, seconds)
    }
    if (phase !== 'running') return

    // Keep movement in Phaser and share progress only when it changes.
    const previous = this.state
    const keys = this.cursors
    const accelerate = keys?.up.isDown ?? false
    this.state = stepRace(this.state, {
      accelerate,
      brake: keys?.down.isDown ?? false,
      // Steering is -1 for left, 1 for right and 0 when both or neither are held.
      steer: Number(keys?.right.isDown ?? false) - Number(keys?.left.isDown ?? false),
    }, seconds)
    if (this.state.laps !== previous.laps || this.state.checkpoints !== previous.checkpoints) {
      setProgress(this.state)
    }
    // Let the player set the grid in motion with the accelerator.
    this.raceStarted ||= accelerate
    if (this.raceStarted) {
      this.advanceOpponents(previous, seconds)
      this.clock = stepRaceClock(this.clock, previous, this.state, delta)
    }

    // Publish the HUD ten times a second and immediately at the finish line.
    const finished = this.finishOrder.includes(0)
    this.hudRefreshMs += delta
    if (this.hudRefreshMs >= 100 || finished) {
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

  private advanceOpponents(previousPlayer: typeof START, seconds: number) {
    const before = [previousPlayer, ...this.opponents]
    this.opponents = this.opponents.map((state, index) => stepOpponent(state, OPPONENTS[index].topSpeed, seconds))
    const after = [this.state, ...this.opponents]
    if (after.some((state, index) => state.laps !== before[index].laps)) {
      this.finishOrder = updateFinishOrder(before, after, this.finishOrder)
    }
    useGameStore.getState().setStandings(rankRacers(after, this.finishOrder))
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
  }
}
