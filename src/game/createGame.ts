import Phaser from 'phaser'

export function createGame(parent: HTMLElement, onReady: () => void) {
  return new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: 960,
    height: 540,
    backgroundColor: '#0f172b',
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: {
      create(this: Phaser.Scene) {
        const { centerX, centerY } = this.cameras.main

        this.add.rectangle(centerX, centerY, 896, 476).setStrokeStyle(2, 0x596a92)
        this.add.rectangle(centerX, centerY - 54, 72, 4, 0x62d8ff)
        this.add.text(centerX, centerY + 8, 'Phaser scene ready', {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '48px',
          color: '#f3f7ff',
        }).setOrigin(0.5)

        onReady()
      },
    },
  })
}
