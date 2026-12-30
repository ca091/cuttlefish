import { createPlayer, type Player } from '@ca091/presentation-3d'
import { deck } from './deck'

declare global {
  interface Window {
    presentation: Player
  }
}
const thumbnails = import.meta.glob<string>('./thumbnails/*.jpg', { eager: true, import: 'default' })
deck.slides.forEach((slide, i) => {
  slide.thumbnail ??= thumbnails['./thumbnails/' + i + '.jpg']
})
const player = createPlayer({ deck, container: document.getElementById('stage')! })
window.presentation = player
const params = new URLSearchParams(location.search)
player.start(Number(params.get('step')) || 0).then(() => {
  if (params.has('freeze')) player.freeze(Number(params.get('freeze')))
})
import.meta.hot?.dispose(() => player.dispose())
