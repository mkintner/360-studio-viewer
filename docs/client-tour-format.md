# .360cnerdai client-tour format

A client tour is a ZIP archive with a root `manifest.json` and one entry for each asset declared in that manifest. The current format is version 5. The reader also recognizes versions 1 through 4 and applies the validation rules for their declared version.

## Manifest

The manifest is UTF-8 JSON with three top-level fields.

| Field | Value |
| --- | --- |
| `format` | The string `360cnerdai`. |
| `version` | An integer from 1 through 5. |
| `project` | Tour data with `kind: "tour"` and `schemaVersion` equal to `version`. |

The `project` object describes the tour:

- `scenes` lists panoramas, their preview assets, initial viewpoints, and optional tile pyramids. The default projection is 2:1 equirectangular. Version 5 can also declare other projections, such as cubemaps. The `assetId` of a client-tour scene refers to a preview.
- `levels` describes map images and optional map links. Scene and map-link positions are normalized image coordinates between 0 and 1.
- `links` contains directional links between scenes. Add a separate link for travel in the opposite direction.
- `route.sceneIds` defines the order of guided stops.
- `presentation.startSceneId` selects the opening scene. `presentation` also describes display mode, framing, and optional viewer settings.
- `infoSpots` can describe supplemental text or media at a scene location. The schema defines additional optional features and their version requirements.
- `assets` maps asset IDs to metadata. Every entry declares its ID, file path, MIME type, byte size, lowercase SHA-256 digest, kind, and name. Images may also declare pixel dimensions.

A tour can include `presentation.openingView` with the opening scene ID and camera, a browsed floor, and map placement and pin label settings. `inset.width` and `inset.height` are fractions of the space inside the stage margins and controls. `inset.x` and `inset.y` are fractions of the remaining horizontal and vertical space after the inset is sized. `splitWidth` stores the map width as a percentage from 25 through 70. Earlier exports can omit `openingView`.

Yaw and pitch are expressed in radians. Zoom is a value from 0 through 100. See the reader's manifest types and validator for field-level constraints and cross-reference checks.

## ZIP contents

Assets live directly under `assets/`. The reader accepts names of the form `assets/<id>.<ext>`, with 1–128 ASCII letters, digits, underscores or hyphens in the file stem. Supported extensions are `png`, `jpg`, `webp`, `mp4`, `mp3`, `wav` and `m4a`, in lowercase. The manifest path controls where an asset is read. Each declared file must exist with its stated size.

Studio web bundles may additionally contain `index.html` and an optional `youtube-player.html`. The package reader ignores the contents of those files. It reads tour data and referenced media through its own viewer.

ZIP paths are unique even when compared case-insensitively. Only regular entries are permitted. The reader validates archive sizes, entry counts, ZIP integrity, and asset SHA-256 digests and media signatures as assets are read. Limits include 32 MiB for the manifest, 256 MiB per asset, 64 GiB for the archive and combined expanded entries, and 250,000 entries.

Client tours contain the media needed for playback. Exported ZIP contents can be inspected with standard archive tools, and bundled media is directly accessible to anyone who has the file.

## Example

[`samples/sample.360cnerdai`](../samples/sample.360cnerdai) contains two synthetic panoramas, a map, links in both directions, and a guided route. Run `unzip -p samples/sample.360cnerdai manifest.json` from the repository root to inspect its manifest. The sample generator requires Python 3 and ImageMagick.
