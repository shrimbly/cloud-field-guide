# How it works

Notes for anyone changing the code. The [README](../README.md) has the short version.

## The interface

* The **dock** shows every cloud as a live picture, from high to low. Pick one to fly to it.
* Its first line names the cloud on show, with its **species** beside it. Point at one for a picture, click to pick it. **Varieties** opens a grid of pictures, for clouds that have any. Choose as many as fit; translucidus and opacus replace each other.
* The **information button** to the left of the species shows the WMO Cloud Atlas photo of what you picked last. Click it to open that page of the Atlas. The photos belong to their photographers and load from the Atlas with a credit. Its [terms](https://cloudatlas.wmo.int/en/copyright.html) allow links, but photos only for personal, non-commercial use. `node scripts/make-atlas.mjs` rebuilds the list of pages in `atlas-data.mjs`.
* **Features**, at the end of the dock, holds the supplementary features and accessory clouds of the Atlas, such as mamma, tuba and pileus. Each has one example, on a cloud that shows it well. The nine that a storm can have are all on the same cumulonimbus capillatus, which stays where it is while the camera goes from part to part. They come first, and the rest go cloud by cloud, so that few steps change the cloud. The examples and their order are in `homes` in the engine's `library.mjs`. On an upright phone the camera goes up close to the part (`VIEWS` in `world.mjs`). A dot and a line mark it (`PARTS` in `pointer.mjs`).
* **Light**, in the first line of the dock, opens the lighting rigs and a strip of the whole horizon, with the real hills around the view. Drag the sun or moon along it. The brighter part is what you see now. `horizon.mjs` paints it on a small 2D canvas, in the colours of the engine's sky, and only when something in it changes. The strip gives more room to a low sun, where each degree changes the light more.
* On a **phone** (`screen.mjs`, `sheet.mjs` and the last part of `style.css`) a sheet takes the place of the dock. At rest it is a card with the name of the cloud. Swipe across it for the next species, and after the last one the next genus. Tap it or pull it up for a short tray: the genera in a row, and the species and varieties of the chosen one under them. Pull it up again, or tap All clouds, to see every genus at once. The sun button opens the light in the same card. The camera keeps the cloud in view above the tray. Pull the sheet down or tap the sky to close it. The other tools are in the menu at the top. A tap on the information button opens the Atlas photo with a link.
* The **altitude bar** shows how high the cloud on screen sits between the ground and 14 km. Hover over it for the numbers. Hide scale, in the menu at the top right with the other tools, hides it with every other height and scale mark. Every view has a scale bar. Changing cloud backs away until both stand in one sky at true size, with height lines across the view, then flies to the new one. Only the camera moves: the new cloud fades in where it stands and the old one fades out. Layers run to the horizon at their real height, so a storm can be seen rising through them. Typical bases and scales are set in `altitude.mjs`.
* **Credits**, at the end of the menu at the top right, names the people and sources behind the app (`creditsPanel` in `controls.mjs`).
* Drag the sky to look around and scroll or pinch to zoom. Hold Shift and drag to move the sun.
* Move over the land with two fingers on a phone or a trackpad, with the right mouse button, or with W, A, S and D. Q goes up and E goes down. Shift makes the keys faster. Click or tap the cloud to turn back to it.
* Keys: Space pauses, R resets the view, N makes a new variation, M shows or hides the scale, F is full screen, H hides the controls.
* The URL has the scene, so it can be copied as a link: `?cloud=stratocumulus&species=castellanus&variety=undulatus&lighting=gold&seed=18`. An example is `?feature=mamma`. A reload after picking something starts again on cumulus humilis (`picked` in `index.html`).

## Volutus

A volutus is a roll of true size, like the morning glory: about 130 km long and 1.2 km deep as stratocumulus, about 70 km and 400 m as altocumulus. The engine keeps it straight in its volume and bends it in the shaders (`course` in `volume.glsl`). It is too long to stand out of sight on a journey, so it forms, or evaporates, behind the other cloud.

## Lightning

Cumulonimbus capillatus and the supercell flicker often: a glow inside the cloud about 12 times a minute in the first and 17 in the second, half of them with a bolt to the ground. The Supp. Features examples on these storms have it too. There is none on journeys or with the system's reduced motion setting on. How often and how strong is set in the engine's `lightning.mjs`.

## Sound

`sound.mjs` plays quiet music and, over it, whatever is near the camera. `hearing` in `core.mjs` says what that is, five times a second.

* **Music:** one piece while the sun is up, another under the moon or once the sun is below the horizon. They are in different keys, so one fades out before the other comes in.
* **Plane:** the engines, by how far off the nearest plane is. That is loud only beside one, and the music steps back for it.
* **Birds:** tūī and bellbird by day and morepork by night, when the camera is less than 500 m over the land (`LOW`), and loudest below 100 m. In the last light they mix. There are none out at sea.

Browsers allow sound only after a click, a tap or a key, so it starts with the first one, which on a first visit is the click that leaves the loading screen. The button beside the menu turns it off and on, and the browser remembers that. It stops while the page is hidden. On an iPhone it mixes with other apps and keeps to the silent switch. A file is only fetched once it is to be heard, and none are with the sound off.

`scripts/make-sound.py` makes the files in `sound/` from the originals. Their credits are in Credits, in the menu, and have to stay there. Browsers keep the files for a year, so after a change `FILES` in `sound.mjs` needs a new number: `npm test` says when.

## The ground

The land under the clouds is the Wairarapa in New Zealand at its real size: the Tararua and Remutaka ranges, the plain with Masterton and the other towns, Lake Wairarapa, the rivers and the coast. Two maps cover it, one of 41 km around Masterton at 10 m a pixel and one of 147 km at 48 m. North of them the land goes on as its mirror image, and elsewhere the sea does. Heights count from the plain, 120 m above the sea.

The camera at rest is `orbitPose` in `core.mjs`. Dragging down takes the eye up and over the cloud. Dragging up brings it down round the cloud, below a layer too, until it nears the ground or a hill. From there it only turns: it never slides along the ground. Clouds with sides are seen from outside and layers from below, never from above. Every stratocumulus is met from just under its base (`CLOSE`). A phone looks up at a layer from no lower than a wide screen does and from no higher than 2 km, and between a storm and a layer it stays below the layer instead of climbing over it (`overview` in `world.mjs`), so there is no dive. `fit` in `world.mjs` puts a cloud with sides a little below the middle of the sky that the controls leave free, with air above it.

The view can be moved over the land (`move` in `core.mjs`) as far as the maps go and 10 km on (`BEYOND`). It keeps its height unless Q or E change it, clears the hills (`landAt`) and stays under 20 km (`CEILING`). Choosing another cloud leads back: from close by the camera flies straight to the view of the pair, and when the old cloud is out of view or far off (`astray`), its own view fades in first (`leave`), so the two are always compared. A new variety or light keeps the view where it is.

On a phone with the sheet up, `fit` frames the cloud for the part above the tray, with a wider lens for most layers (`WIDER`), and the camera eases to the full view as the sheet goes down.

A journey keeps to real time. A machine that cannot keep up shows fewer pixels (`sharpness`) and then fewer frames, never slow motion. A cloud that has faded out is not drawn, and the app stays at most two frames ahead of the GPU (`waiting` in `stage.mjs`), so that it answers at once.

The app opens at `HOME` in `core.mjs`, looking north-west, on a cumulus humilis seen from low down (`OPEN`), with Rangitūmau, 605 m, below it and the Tararuas behind. The clouds and the land share one world and never move against each other: on a journey only the camera travels, and the new cloud stands where the flight finds it. `overview` in `world.mjs` places it beside the old one, and towards the middle of the map once the old one is more than 12 km from it. The bearing also lays a volutus along the valley, clear of the ranges.

Every cloud on show throws its shadow on the land, and lamps come on in the towns at night. The land lies on a ball of 6371 km, so far hills sink below the horizon and the horizon bends from high up, by as much as it really does. The haze thins out with height. Hills hide the clouds behind them (`before` looks for cloud on each side of the land along the line of sight). `ground.mjs` draws it. While the view rests, the land is drawn once and kept (`keepLand` in `stage.mjs`), and only the clouds go on. Anything that changes the land has to be part of the `view` that is passed to it.

**Planes** (`planes.mjs`) fly at 9 to 12 km, at their real size (63 m) and speed (900 km/h), on airways that lie still over the land. The stage shader draws them. The nearest one, once it is more than a speck, is a Boeing 787-9 of Air New Zealand: `airliner.mjs` builds the mesh and the paint and draws it into a small picture of its own. Beside it the clouds are drawn with fewer pixels, as on a journey (`ride` in `core.mjs`), because from up there they cost two or three times as much. From the ground a plane is a pixel or two, so what shows is its vapour trail, drawn a little bolder than in life. A cumulonimbus or supercell always has one of its own (`past`) as the camera arrives. It skims over the top of a cumulonimbus. The supercell is drawn at one and a half times its engine size (`SCALE` in `altitude.mjs`), so its top, near 16 km, stands far above the planes, and its plane passes in front, below the anvil. A click or tap near a plane, or on the near part of its trail, flies up to it (`startChase` in `core.mjs`) and along with it. Drag to look around it and zoom as usual. The next click, or Escape, goes back to the cloud, and so does the edge of the maps. Picking another cloud leaves from there.

The maps in `ground/` are made by `scripts/make-land.py` from LINZ data under CC BY 4.0: New Zealand Contour-Interpolated 8m DEM (made by Geographx) and New Zealand 10m Satellite Imagery 2024-2025 (European Space Agency, Planet). Their credit is in Credits, in the menu, and has to stay there: the licence asks for it. `crowns.webp`, the close detail, comes from the older `scripts/make-ground.py`. `scripts/make-first.py` then makes the small `-first` copies, 0.6 MB in all, which show the land about a second after the first cloud. It sharpens as the full maps arrive. Run it whenever the maps change. Then `scripts/pack.py` makes the full maps smaller without changing a pixel. Browsers keep `ground/`, `sound/`, the pictures and the engine's noise for a year (`vercel.json`), so a changed file needs a new number in its address: `npm test` says when.

## While the camera moves

The land and the clouds are drawn anew for every frame. A cloud starts with a camera pass for its kind. While the view is still, two more are compiled in the background, for that one scene: one for a moving view and one for a still view. What the scene does not use, such as rain or a second layer, is a constant in them (`UNUSED` in the engine's `index.mjs`), so the graphics card leaves it out. On an iPhone that takes about 40% off the time for the cloud. The picture is the same, apart from rounding on a few pixels. A layer whose edge is in view, as on a journey, goes back to the pass for its kind (`WHOLE` in `stage.mjs`).

Changes to the shaders have to be timed on a real graphics card. Drawing in software, as on a server, can point the wrong way: maps of the clear air around a cloud were 15% faster there and up to 40% slower on an iPhone.

`node scripts/bench.mjs . ../other-copy` times moving views of two copies of the app side by side on the graphics card of a Mac.

## Loading

While the app loads, the cumulus it opens on forms out of a clear sky, in the light of the address and in the place where the app will draw it. It is whole before the real one shows (`SHOW` in `index.html`), so the change from one to the other does not show. The page around it is written into `index.html`, so it shows before any other file has come. `loading/cloud.js` draws the cloud in a worker, from one small picture for each light: its colour, how solid it is and when each part of it forms. The percentage follows the real download (`loadingAt` in `index.html`). The name gathers out of a haze and goes back into it, in its own time. On a fast connection the screen stays for 3 seconds so that it can be read (`HOLD` in `index.html`). On a first visit it then asks for a click, a tap or a key (`loadingReady`), in white or, on a pale sky, in dark ink (`inkOn` in `core.mjs`), and the browser remembers that. Later visits go straight on. While it asks, the live view is already behind the name (`unveil` in `core.mjs`): the sky clears first, and the hills come up out of a mist as it sinks. The view stands a little nearer than usual (`--near` in `index.html`) and settles as the controls come, but not on phones, where that looked like the cloud moving. These movements use only `opacity`, `transform`, `scale` and `filter`, so they stay smooth while the page is busy, and the full maps of the land go to the GPU in bands (`BAND` in `ground.mjs`) for the same reason. The name is set in Fraunces at its softest (`SOFT` 100, `opsz` 30), cut down to the letters it needs and written into `index.html`; its licence is `loading/Fraunces-LICENSE.txt`. `reveal` in `core.mjs` hands over to the app, and `loadingFailed` says what went wrong.

After a change to how the clouds, the lights or the opening view look, run `node scripts/make-loading.mjs`. The colours of the sky behind it are listed in `index.html`.

`index.html` names every module and engine file up front, so that they come together and not one after another. `npm test` checks that list too.

## Files

`core.mjs` holds the scene, camera and renders. `controls.mjs` has the interface parts and `dock.mjs` lays them out, or `sheet.mjs` on a phone. `horizon.mjs` paints the sky in the light controls. `vendor/engine` is the cloud engine, with its own [reference](../vendor/engine/README.md).

On a journey the camera keeps one cloud in view at all times: `track` in `world.mjs` moves it straight across the screen as the camera backs away or closes in, and `overview` stands the pair close together, so their sizes compare. Neither moves: the new one fades in as the camera slows down, and the old one fades out before the camera closes in (`fades` in `core.mjs`). That is only between two clouds with sides: next to a layer, the camera itself finds the cloud and leaves it behind. The camera leaves as soon as a cloud is picked, and the new cloud is built a piece a frame (`warm` in the engine) on the way. When paused, drawing stops once the grain has settled.

The small pictures in the dock and menus are shown from store: `thumbs.mjs` keeps what it has drawn in the browser, and `pictures/` holds the dock, the types and the varieties in every light. When the code that shapes or lights the clouds changes, the old pictures stay up while new ones are drawn, a few seconds after loading. After such a change, run `node scripts/make-pictures.mjs` so that nobody has to wait for that. It takes about a minute.
