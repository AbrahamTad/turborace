import { OPPONENTS, PLAYER_CAR_FILE } from './race'

export const assets = `${import.meta.env.BASE_URL}assets/`
export const sceneryKeys = { straight: 'road-straight', left: 'road-left', right: 'road-right' } as const
export const roadsideKeys = {
  gravel: 'roadside-gravel',
  forest: 'roadside-forest-floor',
  meadow: 'roadside-meadow-floor',
  pines: 'roadside-pines',
  rock: 'roadside-rock-bank',
  trees: 'roadside-leafy-trees',
  brush: 'roadside-brush',
} as const

export function preloadTrack() {
  const scenery = [...Object.values(sceneryKeys), ...Object.values(roadsideKeys)]
  const files = [PLAYER_CAR_FILE, ...OPPONENTS.map(({ image }) => image), ...scenery.map(key => `${key}.webp`)]
  return files.map(file => {
    const link = document.createElement('link')
    link.rel = 'preload'
    link.as = 'image'
    link.href = assets + file
    document.head.append(link)
    return link
  })
}
