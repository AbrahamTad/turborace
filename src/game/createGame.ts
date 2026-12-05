import Phaser from 'phaser'
import { RacingScene } from './RacingScene'
import { VIEW_HEIGHT, VIEW_WIDTH } from './road'

export function createGame(parent: HTMLElement, onReady: () => void) {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: VIEW_WIDTH,
    height: VIEW_HEIGHT,
    backgroundColor: '#0f172b',
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: new RacingScene(onReady),
  })
}
