import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, test, vi } from 'vitest'
import { RaceScreen } from '../../src/game/RaceScreen'
import { useGameStore } from '../../src/gameStore'

vi.mock('../../src/gameStore', async importOriginal => {
  const actual = await importOriginal<typeof import('../../src/gameStore')>()
  const store = actual.useGameStore
  // Read the live fixture state during server rendering.
  const selectState = (selector: (state: ReturnType<typeof store.getState>) => unknown) => selector(store.getState())
  return { ...actual, useGameStore: Object.assign(selectState, store) }
})

afterEach(() => useGameStore.setState(useGameStore.getInitialState(), true))

test.each([
  { order: [0, 3, 2, 1], finishTimeMs: 16_000, title: 'Victory!', winner: 'Test driver' },
  { order: [3, 0, 2, 1], finishTimeMs: 22_000, title: 'Race Complete', winner: 'Teal' },
  { order: [2, 3, 0, 1], finishTimeMs: 25_000, title: 'Race Complete', winner: 'Silver' },
  { order: [3, 2, 1, 0], finishTimeMs: 40_000, title: 'Race Complete', winner: 'Teal' },
  { order: [2, 3, 1, 0], finishTimeMs: null, title: 'Did Not Finish (DNF)', winner: 'Silver' },
])('shows $title and names $winner as the winner', ({ order, finishTimeMs, title, winner }) => {
  useGameStore.setState({
    finishTimeMs,
    standings: order.map(racer => ({ racer, finished: racer !== 0 || finishTimeMs !== null })),
  })
  const html = renderToStaticMarkup(<RaceScreen phase="finished" actionRef={null} resultRef={null}
    playerName="Test driver" saveStatus="saved" onRetry={() => {}} />)
  expect(html).toContain(`>${title}</h2>`)
  expect(html).toContain(`Winner <strong>${winner}</strong>`)
  if (finishTimeMs === null) {
    expect(html).toContain('>DNF</span>')
    expect(html).toContain('No race time was saved.')
    expect(html).not.toContain('Race results saved.')
  }
})
