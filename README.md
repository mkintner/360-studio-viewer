# 360 Studio Viewer

A read-only browser player for client tours exported from 360 Studio Builder. Explore panoramas, navigate between scenes, and use a floor map or guided route when the tour includes one.

## Open a tour

1. Get the [Ridge Trail sample](samples/sample.360cnerdai) or export a **Client tour package** from 360 Studio Builder.
2. Download `offline-player.html` from [GitHub Releases](https://github.com/mkintner/360-studio-viewer/releases/latest). Open it in your browser and select the `.360cnerdai` file in its file picker.

The viewer reads local files in the browser. The reader accepts client-tour format versions 1–5. Playback covers the core panorama, map, hotspot and guided-route experience. The player uses the saved opening view when a tour includes one. Use the Studio player for tours that depend on custom skins, timelines, conditional actions or hotspot visibility rules, localization, geographic maps, or scene variant comparison. The standalone viewer plays the base tour with standard markers. External video requires a network connection and opens or loads on request.

## Run or build from source

Use Node.js 22.22 or later and pnpm 11.11.0.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the local URL printed by Vite. Run `pnpm build` to generate the static viewer in `dist/`. Open `dist/offline-player.html` directly for standalone viewing, or serve the build directory over HTTP using `pnpm preview`.

## Read a package in your own application

The TypeScript reader lives at `src/reader.ts`. Import it from this source tree with your browser bundler.

```ts
import { openTourPackage } from './src/reader';

const tour = await openTourPackage(file); // File or Blob
try {
  const openingScene = tour.project.scenes.find(
    scene => scene.id === tour.project.presentation.startSceneId,
  );
  if (openingScene?.previewAssetId) {
    const preview = await tour.readAsset(openingScene.previewAssetId);
    console.log(openingScene.name, preview.type);
  }
} finally {
  tour.dispose();
}
```

The reader also exports `parseTourManifest(input)` and `openTourPackageSource(source)` for applications that supply their own byte-range reader. See the [client-tour format](docs/client-tour-format.md) and the [sample generator](samples/generate.py).

## License

[MIT](LICENSE)
