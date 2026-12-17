# BitAnime Pro v154.2 (Build 220)

## Hero Banner

- Removed the legacy `.v99-cinema-hero * { animation: none !important; }` rule that blocked Hero Banner animations.
- Rebuilt the Hero Banner as a tall, full-bleed editorial cinema layout using `clamp(496px, 64dvh, 558px)`.
- Added dual-layer smooth crossfade with `#v1542HeroPrevImg`, a settled Ken Burns effect, top pagination dots, Studio credit, and staggered text animations.

## Posters and anime themes

- Moved poster rating pills to the top-left: Home uses `top: 8px; left: 8px;`; My List uses `top: 38px; left: 8px;`, preventing overlap with Season 1 text.
- Added the per-anime dynamic theme engine `__v1542ApplyAnimeTheme` to style the detail backdrop, player bar, and episode tiles from each anime's palette, replacing the shared brown canvas.

## Scrolling

- Eliminated the empty bottom scroll space across all tabs.
