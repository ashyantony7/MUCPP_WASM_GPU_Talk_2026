# Building a C++ / WASM GPU renderer

Slides from my talk at MUC++ on 22 December 2026, made with [reveal.js](https://revealjs.com).

**[Open the slides in your browser](https://ashyantony7.github.io/MUCPP_WASM_GPU_Talk_2026/)**

[![Title slide](media/preview.png)](https://ashyantony7.github.io/MUCPP_WASM_GPU_Talk_2026/)

## Run it

```sh
./serve.sh
```

Then open http://localhost:8080. It needs Python 3 and works offline. Opening `index.html` directly won't load the live demo.

Useful keys: arrows to move, `Esc` for the overview, `F` for fullscreen, `H` for the stats panel on the demo slide.

## Use the design for your own slides

| File | What it is |
|---|---|
| `theme/paper.css` | The reusable theme: paper background, colours, fonts, code blocks, footer |
| `theme/slides.css` | Layouts for the individual slides in this talk |
| `js/figures.js` | The canvas figures, footer page number and click steps |
| `index.html` | The slides |

To start a new deck, keep `vendor/`, `theme/paper.css` and `js/figures.js`, and replace the sections in `index.html`:

```html
<section>
  <div class="kicker"><span class="dot"></span>Small label</div>
  <h2>A title with an <em>accent.</em></h2>
  <p class="lede">One or two sentences.</p>
</section>
```

The colours and fonts are variables at the top of `paper.css`.

## Licence

The slides, theme and figures are under the [MIT licence](LICENSE).

Not covered by it:

- `demos/shapes/awv.js` and `awv.wasm`: a compiled build of my renderer, included only to run the demo. All rights reserved.
- `media/muc-2025-talk.jpg`: a frame from the MUC++ recording of my 2025 talk.
- `vendor/`: reveal.js (MIT), highlight.js (BSD 3-Clause) and the fonts Fraunces, IBM Plex Sans and JetBrains Mono (SIL Open Font License). Their licences are in the same folders.
