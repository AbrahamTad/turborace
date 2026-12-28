import Phaser from 'phaser'
import { RacingScene } from './RacingScene'
import type { DrivingAction } from './race'
import { VIEW_HEIGHT, VIEW_WIDTH } from './road'

export function createGame(parent: HTMLElement, heldControls: ReadonlySet<DrivingAction>, onReady: () => void) {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: VIEW_WIDTH,
    height: VIEW_HEIGHT,
    backgroundColor: '#0f172b',
    // Load images the same way as the preload links so they are not fetched twice.
    loader: { imageLoadType: 'HTMLImageElement' },
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: new RacingScene(heldControls, onReady),
  })
}
