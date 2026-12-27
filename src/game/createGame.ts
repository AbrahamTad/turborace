import Phaser from 'phaser'
import { RacingScene } from './RacingScene'
import type { DrivingAction } from './race'
import { VIEW_HEIGHT, VIEW_WIDTH } from './road'

// GameCanvas gives Phaser a place to draw and a function to call when ready.
export function createGame(parent: HTMLElement, heldControls: ReadonlySet<DrivingAction>, onReady: () => void) {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: VIEW_WIDTH,
    height: VIEW_HEIGHT,
    backgroundColor: '#0f172b',
    // Match the image preloads so Phaser can reuse their responses.
    loader: { imageLoadType: 'HTMLImageElement' },
    // Fit the game into the React layout while keeping its proportions.
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: new RacingScene(heldControls, onReady),
  })
}
