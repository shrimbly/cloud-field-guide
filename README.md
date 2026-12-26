<div align="center">

# Cloud Field Guide

Every kind of cloud, at its true size, live in your browser.

**[cloudfieldguide.app](https://www.cloudfieldguide.app)**

Built on [Cloud Lab](https://github.com/lovisdotio/cloud-lab) by [Lovis Odin](https://github.com/lovisdotio), who made the original real-time cloud renderer.

<a href="https://www.cloudfieldguide.app"><img src="docs/app.jpg" alt="A cumulus humilis over green hills, with a dock below it showing every type of cloud" width="100%"></a>

</div>

## What's in it

- **The whole family.** All 10 cloud types in the [WMO Cloud Atlas](https://cloudatlas.wmo.int/en/descriptions-of-clouds.html), with their species, varieties and features such as mamma and pileus.
- **True scale.** Clouds sit at their real height and size, so you can see how far a storm towers over a cumulus.
- **A real place.** The land below is the Wairarapa in New Zealand, built from survey heights and satellite images.
- **Any light.** Choose from seven skies, from dawn to moonlight, or drag the sun yourself.
- **Sound that follows the scene.** Quiet music by day and by night, the engines of a plane you fly beside, and New Zealand birds near the ground.

## Controls

| | Mouse and keyboard | Touch |
| :-- | :-- | :-- |
| **Look around** | Drag | Drag |
| **Zoom** | Scroll | Pinch |
| **Move over the land** | Right-drag, or <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> | Drag with two fingers |
| **Go up or down** | <kbd>Q</kbd> or <kbd>E</kbd> | |
| **Turn back to the cloud** | Click it | Tap it |
| **Move the sun** | <kbd>Shift</kbd> and drag | Drag it in Light |

## Run it locally

You need Node, Python 3 and a browser with WebGL 2. There is nothing to install or build.

```sh
git clone https://github.com/shrimbly/cloud-field-guide.git
cd cloud-field-guide
npm run serve
```

Then open <http://127.0.0.1:8771>. `npm test` runs the engine's tests.

To change the code, start with [How it works](docs/how-it-works.md) and the [engine reference](vendor/engine/README.md).

## Credits and license

- **Code:** [MIT](LICENSE). The engine in `vendor/engine` is a modified copy of Cloud Lab, [copyright Lovis Odin](vendor/LICENSE).
- **Land:** contains data sourced from the [LINZ Data Service](https://data.linz.govt.nz/), adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Heights by Geographx, satellite images from the European Space Agency and Planet. The MIT License does not cover the maps in `ground/`.
- **Sound:** music by [Scott Buckley](https://www.scottbuckley.com.au/) and birds from the [Department of Conservation (NZ)](https://www.doc.govt.nz/nature/native-animals/birds/bird-songs-and-calls/), both adapted under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The plane is made from [a recording](https://freesound.org/s/168079/) by unfa (CC0). The MIT License does not cover the files in `sound/`.
- **Cloud Atlas photos:** shown in the app but not part of this repository. They belong to their photographers.
