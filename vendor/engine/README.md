# Cloud Lab renderer

Copy the entire `engine` folder next to your entry module and serve both over HTTP. The runtime uses WebGL 2 and native ES modules. It loads the GLSL and the noise tile relative to `index.mjs`. No installation, external requests or framework are required.

## Minimal integration

```html
<canvas id="view" width="1280" height="720"></canvas>
<script type="module">
  import {createCloudRenderer, scene, frame} from './engine/index.mjs';

  const canvas = document.querySelector('#view');
  const clouds = await createCloudRenderer(canvas);
  const state = scene({cloud: 'cumulus', lighting: 'gold', seed: 18});
  const camera = frame(state.cloud, canvas.width / canvas.height);

  function animate(ms) {
    clouds.draw(state, camera, ms / 1000);
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);
</script>
```

The engine owns the WebGL state of its canvas. For integration into a separate 3D renderer, use an independent canvas or OffscreenCanvas and upload its image as a background texture. The returned image is opaque, display-referred RGB. It already includes the sky, haze, tone mapping and lens pass. Avoid a second tone map. The renderer never installs event listeners or starts its own clock.

## Inputs

`clouds` and `lighting` export separate catalogs. Use the keys below when calling `scene`.

| Cloud | Form |
| --- | --- |
| cumulus | Rising cells separated by entrained air |
| cumulonimbus | Deep updrafts and a sheared anvil |
| cirrus | Thin ice streamers and falling fibres |
| lenticular | One or a few smooth wave lenses |
| stratocumulus | Broken rows of shallow cells |
| supercell | A turning updraught with shallow grooves winding round it, a very wide, uneven anvil with a low dome on it, a broad area of cloud and rain downwind, and a wall cloud under a flat, rain-free base |
| sea | Rolling deck with emergent towers |
| altocumulus | Mid-level sheet of small, regular cells |
| cirrocumulus | High sheet of fine grains and ripples |
| cirrostratus | Thin, transparent ice veil |
| altostratus | Grey sheet that dims the sun |
| nimbostratus | Thick, dark layer with a ragged base |
| stratus | Low, uniform grey layer |

### Cloud Atlas classification

`genera`, `species` and `varieties` export the classification of the WMO International Cloud Atlas: ten genera, fifteen species and nine varieties, each with its abbreviation and which genus admits which. Every family belongs to one genus, and `clouds[id].variants` lists the species and varieties its recipe can draw. Pass them to `scene`. Anything the Atlas or the recipe does not admit is dropped, so a scene never carries an invalid name.

```js
const state = scene({cloud: 'stratocumulus', species: 'castellanus', varieties: ['undulatus']});
classification(state).label; // "Sc cas un"
```

Every genus and every species the Atlas admits for it can be drawn. Translucidus and opacus scale the extinction (`thin` sets how far for each cloud), and opacus also closes gaps. The other varieties change the arrangement of the scaffold. `admits(genus, species)` leaves out pairs the Atlas does not list, and `exclusive` lists varieties that rule each other out, such as lacunosus and undulatus. A species, or a species with a variety, can bring its own shading or framing: `resolve(cloud, species, varieties)` returns the family's settings with those applied, and `frame(cloud, aspect, species, bearing, varieties)` uses them. Pass the varieties: cumulus radiatus, for one, is a whole field of clouds. Per-cloud settings: `relief` is how far noise pushes the surface about, `shade` darkens scud, and `rain` places falling rain.

### Supplementary features and accessory clouds

Mamma, tuba, pileus and the rest are not clouds of their own. They belong to a cloud, so they are named after it. `features` exports the Atlas's eleven supplementary features and four accessory clouds (marked `accessory`), and each genus lists those it can have.

```js
const state = scene({cloud: 'cumulonimbus', features: ['incus', 'mamma']});
classification(state).label; // "Cb cap inc mam"
```

| Feature | Drawn on |
| --- | --- |
| incus, arcus | cumulonimbus capillatus; arcus also on calvus and cumulus congestus; incus also on the supercell |
| mamma | the anvil of cumulonimbus and the supercell, cirrus spissatus, and the base of cirrocumulus, altocumulus, altostratus and stratocumulus |
| virga, praecipitatio | cumulus congestus, cumulonimbus, stratocumulus, altostratus, nimbostratus; virga also on altocumulus and cirrocumulus, praecipitatio on stratus |
| murus, cauda, flumen | supercell; murus also on cumulonimbus capillatus |
| tuba | cumulus congestus, cumulonimbus, supercell |
| asperitas, cavum | stratocumulus and altocumulus stratiformis; cavum also on cirrocumulus |
| fluctus | cumulus humilis, cirrus spissatus, altocumulus, stratocumulus, stratus |
| pileus, velum | cumulus mediocris and congestus, cumulonimbus |
| pannus | cumulus congestus, cumulonimbus, altostratus, nimbostratus |

`featuresFor(cloud, species)` lists what a cloud can have and `given(cloud, species)` what it has when `features` is left out: a cumulonimbus capillatus comes with its anvil, rain and arcus. Pass `features: []` for none. A scene drops a feature its cloud cannot have, one that a variety or an earlier feature rules out (`clash(a, b)`), and adds the one it hangs from (`NEEDS`: mamma need the anvil, cauda the wall cloud). Give `resolve` and `frame` both kinds of mark: `frame(cloud, aspect, species, bearing, marks(state))`. Some features ask for a view of their own, and `gaze` is the pitch to look at them from.

`forms.mjs` draws the features that have a body: arcus, murus, cauda, flumen, pannus, fluctus. `volume.glsl` presses mamma and asperitas into a base (`hang`) and lowers it above a wall cloud (`sunk`). `trace.glsl` draws tuba, pileus, velum, the hole of cavum, rain and trails. A feature uses its own random numbers, so the cloud that carries it keeps its shape.

Light keys are `alpine`, `silver`, `dawn`, `gold`, `ember`, `storm` and `moon`. For a new light with its own angles, create a fresh scene or assign the new bearing and elevation along with the key.

```js
import {lighting} from './engine/index.mjs';
const {bearing, elevation} = lighting.silver;
Object.assign(state, {lighting: 'silver', bearing, elevation});
```

| Property | Studio range | Meaning |
| --- | --- | --- |
| seed | 0 … 4294967295 | Unsigned 32-bit seed |
| density | 0.15 … 2.5 | Extinction multiplier |
| erosion | 0.25 … 2.2 | Edge breakup and porosity |
| wind | 0 … 24 | Time multiplier. Zero freezes the volume. |
| shear | −2 … 2 | Signed horizontal transport, stronger at the top |
| lift | 0 … 2 | Convection amplitude |
| swirl | 0 … 2 | Rotation and small eddies |
| pass | 0 … 6 | Composite, distance field, density, sun visibility, direct light, primitives, voxels |
| assembly | 0 … 1 | Fraction of the assembly animation for pass 5 |
| slice | 0 … 1 | Section coordinate along Z in density and voxel views, Y in field view |
| reveal | 0 … 1 | Screen fraction occupied by the diagnostic view |
| bearing | −180 … 180 | Azimuth in degrees from +Z towards +X |
| elevation | −35 … 89 | Light elevation in degrees |
| scattering | 0.12 … 2 | Multiple scattering and diffuse fill |
| rays | 0 … 3 | Volumetric and fine shaft intensity |
| haze | 0 … 2.5 | Atmospheric depth |
| exposure | −2.5 … 2.5 | Stops |

Use `frame(cloud, aspect)` for the authored view, or `orbit(target, distance, yaw, pitch, fov)` for a custom camera. A camera is a plain object with `position: [x,y,z]` in kilometres, `yaw`, `pitch` and optional `roll` in radians, and `fov` in vertical degrees. Y is up. The camera looks along +Z at zero rotation. Each cloud exposes its centre of interest in `clouds[id].focus`.

## Render calls

* `renderer.draw(state, camera, seconds, {quality: 1, accumulate: true, history: 0.88})` returns the canvas. Quality 0 favours motion, 1 favours live detail and 2 favours stills. Camera and appearance edits clear the temporal history. Pass `accumulate: false` on a time jump, and `adrift: true` with a lower `history` to keep averaging while the camera moves very slowly.
* `renderer.still(state, camera, seconds, 8)` resets history and integrates eight jittered passes at the canvas dimensions. For a 4K frame, set width to 3840 and height to 2160 before calling it.
* `renderer.dispose()` releases the engine's GPU resources. Recreate it after context loss.
* `renderer.warm(state)` gets ready for a scene in short steps, one a call, and returns true when `draw` has nothing left to build. Call it once a frame while another renderer keeps drawing, and changing cloud does not stall. `shapes.mjs` builds the scaffold in a worker and keeps the last few.
* `createCloudRenderer(canvas, {general: true})` uses one camera pass for every kind of cloud. By default each kind gets a faster one of its own, compiled in the background. Small pictures of many clouds are better off with the general one.

## Lightning

Cumulonimbus capillatus and the supercell can have lightning. It is off unless asked for: `renderer.draw(state, camera, seconds, {lightning: 1, ground: -1.2})`. The number is its strength, 0 to 1, and `ground` is the height a bolt ends at, in the units of the scene. `flashAt(cloud, species, seed, seconds)` says what there is at a moment, so a film or a test can find a flash. `still` draws none.

Every flash lights the cloud from within, and about half also send a thin bolt down through the rain. `lightning.mjs` decides when and where, `lightning.glsl` marches the cloud once more at a third of the size for the light, and only while there is a flash. The light is added before tone mapping, so it shows in the shade and hardly at all on sunlit cloud. Flashes are kept calmer than real ones, one at a time with two soft pulses at most, for people who are sensitive to flicker. Leave lightning off for those who ask for reduced motion.

## Time and inspection

A scene has no implicit clock. The renderer samples a deformation of the density and lighting coordinates, with secondary erosion moving at three scales. For interactive speed control, keep `wind: 1` and integrate a simulation clock with `seconds += dt * speed`. For a movie, pass `frameIndex / fps` and call `renderer.still(state, camera, seconds, 3)` once per frame.

Set `pass: 2, slice: 0.44` for a section through the eroded volume. Warm colours mark the intersection, blue shows mass beyond it. Pass 1 contours the coarse distance field. The grid is drawn in world space. Pass 3 maps cached optical thickness to colour. Pass 4 removes the multiple-scattering and fill terms. Set `reveal: 0.5` to compare the selected pass on the left with the complete image on the right.

### Inspect the data

Pass 5 renders parametric rings from the exact ellipsoid centres and radii emitted by the seed recipe. The assembly control separates the centres and scales the rings before settling them at their original values. Pass 1 shows the smooth union sampled on the coarse grid. Pass 6 projects samples from the 160 × 112 × 160 density texture. These three views show the construction space before advection. Pass 2 adds motion and fine erosion, with an optional cutaway. In pass 3, lines run along the direction of the sun and are attenuated using the optical depth cache.

After drawing, `renderer.profile()` reads one 256-sample line from the GPU. The returned `lobes` array holds groups of seven floats (centre XYZ, radii XYZ and blend width). Each group of four bytes in `values` encodes distance, density, light transmittance and illuminated mass. Divide bytes by 255, then convert the first channel to kilometres with `(x − 0.5) × 1.68`. The sample axis is X for the construction views and the incident light direction for the shading views. Samples describe the stored fields, before camera-dependent detail. Copy the array if you need to retain it. GPU readback can stall drawing, so the studio only requests a profile when the inspector is open.

## How the light is built

The CPU builds an ellipsoidal distance field per seed. A GPU pass carves its 160 × 112 × 160 density volume. Another pass integrates visibility along the light direction and builds diffuse upper and lower visibility cones in a 96 × 72 × 96 cache. Mip levels of illuminated mass estimate light arriving from neighbouring lobes. The camera pass resolves fine erosion, local shadows and Beer–Lambert transmission. Multiple scattering uses successively broader phase terms and reduced optical depths. A separate integration samples shadows in the air. The lens pass uses the transmittance image for fine shafts, with a soft bloom and grain.

Cirrus, fibrous cirrostratus and virga are falling ice, and take a separate path. `ice.mjs` lays generating cells on a map that tiles, and `ice.glsl` drags each cell down through a sheared wind and combs it into fibres along the curve it falls on. The result is two thin sheets, upper and lower, that `trace.glsl` meets once per view ray in place of marching them. The styles in `ice.mjs` set fall length, curl, fraying and strength for each species. Castellanus and floccus turrets are still volume. The virga of altocumulus floccus is the exception to the sheets: with `strung` set, `meetTrails` in `trace.glsl` follows each trail back up to the cell it fell from, so it stays attached to its tuft from every side.

The anvil of cumulonimbus capillatus is ice too, but thick, so it stays in the volume. `anvil` in `library.mjs` says where the updraught meets the lid and how high ice begins. Above that, `volume.glsl` replaces the billows with fibres that follow the outflow and evaporate at different distances, and gives them soft edges.

These are real-time approximations. The light cache follows advected geometry and resolves fine motion in the camera pass. A dense core can still become opaque. Wide layers use mirrored tiles with distant haze. The same seed reproduces the same form, with small pixel differences possible across GPU drivers.

The optional Node script `node engine/noise.mjs` regenerates `cells.gz` locally.
