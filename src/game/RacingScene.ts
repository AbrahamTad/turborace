import Phaser from 'phaser'
import { CHECKPOINTS, isOffRoad, START, stepRace } from './race'
import { CAR_Y, drawBackdrop, drawRoad, VIEW_WIDTH } from './road'

// The scene reads input, updates the race state and draws the result.
export class RacingScene extends Phaser.Scene {
  private readonly onReady: () => void
  private state = START
  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys
  private road!: Phaser.GameObjects.Graphics
  private car!: Phaser.GameObjects.Graphics
  private progress!: Phaser.GameObjects.Text
  private speedometer!: Phaser.GameObjects.Text

  constructor(onReady: () => void) {
    super('Race')
    this.onReady = onReady
  }

  // Phaser calls create when the scene starts, before the first update.
  create() {
    this.state = START
    this.cursors = this.input.keyboard?.createCursorKeys()
    drawBackdrop(this.add.graphics())
    this.road = this.add.graphics()
    this.car = this.add.graphics()
    this.car.fillStyle(0x111726, 0.65).fillEllipse(0, 3, 92, 22)
    this.car.fillStyle(0x182940).fillRoundedRect(-43, -30, 86, 35, 7)
    this.car.fillStyle(0x72b8d7).fillRoundedRect(-33, -40, 66, 27, 8)
    this.car.fillStyle(0x324764).fillRoundedRect(-24, -36, 48, 15, 4)
    this.car.fillStyle(0x141d2e).fillRect(-34, -16, 68, 13)
    this.car.fillStyle(0xf17693).fillRoundedRect(-35, -14, 20, 5, 2)
    this.car.fillStyle(0xf17693).fillRoundedRect(15, -14, 20, 5, 2)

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

  // Read the held keys every frame and pass the elapsed time in seconds.
  update(_time: number, delta: number) {
    const keys = this.cursors
    this.state = stepRace(this.state, {
      accelerate: keys?.up.isDown ?? false,
      brake: keys?.down.isDown ?? false,
      // Steering is -1 for left, 1 for right and 0 when both or neither are held.
      steer: Number(keys?.right.isDown ?? false) - Number(keys?.left.isDown ?? false),
    }, delta / 1000)
    this.draw()
  }

  // Use the same race state to place the car and show speed and lap progress.
  private draw() {
    const { lateral, lateralSpeed, speed, laps, checkpoints } = this.state
    drawRoad(this.road, this.state)
    this.car.setPosition(VIEW_WIDTH / 2 + lateral * 11.76, CAR_Y)
    this.car.setRotation(lateralSpeed * 0.012)
    this.progress.setText(`Laps ${laps}  ·  CP ${checkpoints}/${CHECKPOINTS.length}`)
    const roadStatus = isOffRoad(lateral) ? '  ·  Off road' : ''
    this.speedometer.setText(`${Math.round(speed * 3.6)} km/h${roadStatus}`)
  }
}
