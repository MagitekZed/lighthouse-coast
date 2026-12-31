# Lighthouse Coast

Keep the lights on a dangerous coast. Build by day, guide ships by night.

**Play it: [zedtlabs.dev/lighthouse-coast](https://zedtlabs.dev/lighthouse-coast/)**

![A night on the first coast: three lighthouses turning, one ship drifting toward the rocks](docs/images/night.png)

By day you spend oil on lighthouses, mirrors, buoys and fields, and the chart shows where
tonight's ships will run into trouble. By night the lamps turn, the ships sail their own
courses, and whatever oil you kept lets you swing a light by hand.

- **Campaign:** eleven coasts, each with a new danger, and a small story told in letters. A coast you have kept can be taken on again as a challenge: other tides, other weather, and no danger marked on the chart.
- **The Long Watch:** four coasts in one sitting, three nights on each, by a way you choose. The coasts change places from one run to the next, and most of them lie turned over. What you build stays behind, but the crew learn from it. Five gifts along the way, chosen from sixteen, each change how the coast is kept, and there is a bargain to weigh at every stop between two coasts. Some coasts have a rule of their own, and every run ends with one of three great nights, named before you set out.
- **Watch Island:** one coast, for as long as you can hold it.
- **Drawn in code:** the art, music and sound are all made as the game runs. The only asset is one font.

It is still in testing, so an update may reset saved games.

![The same coast by day, with the forecast printed along the shipping lane](docs/images/day.png)

## Running it yourself
Needs a recent version of Node (24 is what it is tested with).

```sh
npm install
npm run dev      # http://localhost:5173
npm test
npm run build    # to dist/
```

Built with TypeScript, Vite and PixiJS. [DESIGN.md](DESIGN.md) explains how the game works and
why; [CLAUDE.md](CLAUDE.md) covers how the code is laid out.
