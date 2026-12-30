import { defineDeck } from '@ca091/presentation-3d'
import { blank } from './scenes/blank'

export const deck = defineDeck({
  title: '未命名演示',
  scenes: { blank },
  slides: [{ id: 'start', scene: 'blank', beats: ['start'] }],
})
