import Phaser from 'phaser'
import { useGameStore } from '../gameStore'
import { CHECKPOINTS, isOffRoad, START, stepRace } from './race'
import { createCarShadow, createScenery, PLAYER_CAR, preloadRaceImages, prepareRaceImages } from './raceImages'
import { CAR_Y, drawBackdrop, drawRoad, playerRoadX, projectRoad, VIEW_WIDTH } from './road'
import { createGround, createRoadsideProps, drawRoadside, preloadRoadside } from './roadside'

// The scene reads input, updates the race state and draws the result.
export class RacingScene extends Phaser.Scene {
  private readonly onReady: () => void
  private state = START
  private raceVersion = 0
  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys
  private road!: Phaser.GameObjects.Graphics
  private roadside!: Phaser.GameObjects.Graphics
  private carShadow!: Phaser.GameObjects.Image
  private car!: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics
  private updateGround!: ReturnType<typeof createGround>
  private updateScenery!: ReturnType<typeof createScenery>
  private updateRoadsideProps!: ReturnType<typeof createRoadsideProps>
  private progress!: Phaser.GameObjects.Text
  private speedometer!: Phaser.GameObjects.Text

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
    this.state = START
    const store = useGameStore.getState()
    store.restartRace()
    this.raceVersion = useGameStore.getState().raceVersion
    this.sound.mute = store.playerSettings?.sound_enabled === false
    const unsubscribe = useGameStore.subscribe((current, previous) => {
      if (current.playerSettings !== previous.playerSettings) {
        this.sound.mute = current.playerSettings?.sound_enabled === false
      }
    })
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe)
    this.cursors = this.input.keyboard?.createCursorKeys()
    prepareRaceImages(this)
    drawBackdrop(this.add.graphics())
    this.updateGround = createGround(this)
    this.updateScenery = createScenery(this)
    this.updateRoadsideProps = createRoadsideProps(this)
    this.road = this.add.graphics()
    this.roadside = this.add.graphics()
    this.carShadow = createCarShadow(this)
    this.car = this.createCar()

    const textStyle = {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '28px',
      fontStyle: 'bold',
      color: '#f3f7ff',
      backgroundColor: '#11182e',
      padding: { x: 12, y: 7 },
    }
    this.progress = this.add.text(18, 18, '', textStyle)
    this.speedometer = this.add.text(VIEW_WIDTH - 18, 18, '', textStyle).setOrigin(1, 0)
    this.draw()
    this.onReady()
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
    const { raceVersion, setProgress } = useGameStore.getState()
    if (this.raceVersion !== raceVersion) {
      this.raceVersion = raceVersion
      this.state = START
      this.draw()
      return
    }

    // Keep movement in Phaser and share progress only when it changes.
    const { laps, checkpoints } = this.state
    const keys = this.cursors
    this.state = stepRace(this.state, {
      accelerate: keys?.up.isDown ?? false,
      brake: keys?.down.isDown ?? false,
      // Steering is -1 for left, 1 for right and 0 when both or neither are held.
      steer: Number(keys?.right.isDown ?? false) - Number(keys?.left.isDown ?? false),
    }, delta / 1000)
    if (this.state.laps !== laps || this.state.checkpoints !== checkpoints) {
      setProgress(this.state)
    }
    this.draw()
  }

  // Use the same race state to place the car and show speed and lap progress.
  private draw() {
    const { distance, lateral, lateralSpeed, speed } = this.state
    const { laps, checkpoints } = useGameStore.getState().progress
    const road = projectRoad(this.state)
    this.updateGround(distance, lateral)
    this.updateScenery(distance, lateral)
    this.updateRoadsideProps(road)
    drawRoad(this.road, road)
    drawRoadside(this.roadside, road)
    const carX = playerRoadX(road, lateral)
    this.carShadow.setPosition(carX, CAR_Y - 2)
    this.car.setPosition(carX, CAR_Y)
    this.car.setRotation(lateralSpeed * 0.005)
    this.progress.setText(`Laps ${laps}  ·  CP ${checkpoints}/${CHECKPOINTS.length}`)
    const roadStatus = isOffRoad(lateral) ? '  ·  Off road' : ''
    this.speedometer.setText(`${Math.round(speed * 3.6)} km/h${roadStatus}`)
  }
}
