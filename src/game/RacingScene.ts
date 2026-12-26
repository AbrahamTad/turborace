import Phaser from 'phaser'
import { useGameStore } from '../gameStore'
import { isOffRoad, rankRacers, type DrivingAction } from './race'
import { RaceSimulation } from './raceSimulation'
import {
  createCarShadow, createOpponentView, createScenery, placeCar, PLAYER_CAR, preloadRaceImages, prepareRaceImages,
} from './raceImages'
import { CAR_Y, drawBackdrop, drawRoad, playerRoadX, projectRoad, VIEW_HEIGHT } from './road'
import { createGround, createRoadsideProps, drawRoadside, preloadRoadside } from './roadside'

// The scene reads input, updates the race state and draws the result.
export class RacingScene extends Phaser.Scene {
  private readonly onReady: () => void
  private readonly heldControls: ReadonlySet<DrivingAction>
  private race = new RaceSimulation()
  private hudRefreshMs = 0
  private raceVersion = 0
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
    this.race = new RaceSimulation()
    this.hudRefreshMs = 0
  }

  private createCar() {
    if (this.textures.exists(PLAYER_CAR)) {
      // Anchor the wheels to the road, above the image's transparent padding.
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
    const store = useGameStore.getState()
    if (this.raceVersion !== store.raceVersion) {
      this.raceVersion = store.raceVersion
      this.resetGrid()
      this.draw()
      return
    }
    if (store.phase !== 'running') return

    const { race, cursors: keys, heldControls: held } = this
    const previous = race.player
    const hit = race.advance({
      accelerate: held.has('accelerate') || !!keys?.up.isDown,
      brake: held.has('brake') || !!keys?.down.isDown,
      steer: Number(held.has('right') || !!keys?.right.isDown) - Number(held.has('left') || !!keys?.left.isDown),
    }, delta)
    const { player } = race
    store.setStandings(rankRacers([player, ...race.opponents], race.finishOrder))
    if (store.collision !== race.collision) store.setCollision(race.collision)
    if (player.laps !== previous.laps || player.checkpoints !== previous.checkpoints) store.setProgress(player)

    // Publish the HUD ten times a second and immediately at a finish or impact.
    this.hudRefreshMs += delta
    if (this.hudRefreshMs >= 100 || player.laps !== previous.laps || race.ended || hit) {
      this.hudRefreshMs %= 100
      store.setTelemetry({
        ...race.clock,
        speedKph: player.laps ? 0 : Math.round(player.speed * 3.6),
        offRoad: isOffRoad(player.lateral),
      })
    }
    this.draw()
    if (player.laps > previous.laps && race.playerFinishMs !== null) {
      store.recordPlayerFinish(race.playerFinishMs)
    }
    if (race.ended) store.finishRace()
  }

  private draw() {
    const { player, opponents, crash } = this.race
    const { distance, lateral, lateralSpeed } = player
    const road = projectRoad(player)
    this.updateGround(distance, lateral)
    this.updateScenery(distance, lateral)
    this.updateRoadsideProps(road)
    drawRoad(this.road, road)
    drawRoadside(this.roadside, road)
    const reducedMotion = this.motionPreference.matches
    this.drawOpponents(road, opponents, index => crash.pose(index, reducedMotion))
    const carX = playerRoadX(road, lateral)
    placeCar(this.car, this.carShadow, carX, CAR_Y, 1, lateralSpeed * 0.005, crash.pose(0, reducedMotion))
    crash.draw(this.sparks, road, reducedMotion)
    crash.camera(this.cameras.main, reducedMotion)
  }
}
