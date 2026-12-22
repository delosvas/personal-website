<img src="assets/icon.svg" width="64" height="64" alt="">

# Personal website

One cloud of points that turns into each thing I work on: a 12-lead ECG, the 3D loop behind it, the attention heads of a language model, a cluster, a globe, a chess pawn, and paper again. Scroll drives it, and a real heartbeat keeps the time.

```sh
npm install
npm run dev      # local site
npm test         # checks the data and the shapes
npm run build    # static files in dist/
```

| File | What it holds |
|---|---|
| `index.html` | The plain card at `/` |
| `more/index.html` | All the text of the 3D page at `/more/` |
| `src/main.js` | `STOPS` lists the shape, colours and camera of each section, in page order |
| `src/shapes.js` | Where every point goes |
| `src/name.js` | How the letters of the name stretch |
| `src/shaders.js` | How points move, glow and turn into ink |
| `scripts/build_data.py` | Rebuilds `public/*.bin` from the sources below |

The site respects the reduced motion setting and stays readable without WebGL.

## Data

- ECG: [PTB-XL 1.0.3](https://physionet.org/content/ptb-xl/1.0.3/), Wagner et al., [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), modified.
- Coastlines: [Natural Earth](https://www.naturalearthdata.com/), public domain.
