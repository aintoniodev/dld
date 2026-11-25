# Interface sounds: origin and licence

The site has no sound files. Every interface sound is **synthesized in the browser** with the Web Audio API by
`src/graph/sounds.ts`: a few short sine or triangle tones, shaped by a gain envelope. They were written for this site
by its author, so nothing is copied from another site or sample library, and nothing needs a third-party licence.

| Sound | When | Tones (Hz) |
| --- | --- | --- |
| `type` | A character is typed in the search box | 1318.51 (triangle) |
| `select` | A Term is selected (graph, search, link) | 523.25, 783.99 |
| `move` | Moving from one Term to another (← →, Previous / Next) | 659.25, 739.99 (triangle) |
| `close` | The Term panel is closed | 659.25, 440 |
| `toggle` | A setting is changed | 587.33 (triangle) |
| `copied` | A link or Markdown is copied | 698.46, 880, 1046.5 |

The tones are original work of the site's author (the repository has no separate licence file for them). Because they are
generated and not recorded, there is no file to attribute, and the Content Security Policy needs no `media-src` change.

## Behaviour

- On by default. Nothing plays, and no audio context is created, until the reader's first press, tap or key press
  (browsers require a gesture before audio may start).
- The **Mute** switch in the settings menu turns every sound off. The choice is kept in `localStorage` under `dld-muted`.
- Reduced motion does not change sounds; it only turns off the loading screen's word-by-word reveal and other animation.

## If a recorded sound is ever added

Put the file under `public/`, and add a row here with its author, source URL and licence (CC0 or a licence that allows
redistribution), before merging.
