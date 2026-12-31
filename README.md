# Kolkata Rush

A 3D street racer for the browser with two maps, chosen at the top of the menu: a circuit in Kolkata and a mountain
sprint on [Hill Cart Road in Darjeeling](#map-2-darjeeling). Map 1 is a circuit of 15.9 km on real roads: from Eco Park Gate 1 down
Biswa Bangla Sarani, under Biswa Bangla Gate, past Nazrul Tirtha and over the bridge into Sector V, by Technopolis, over
the Nabadiganta flyover and along the Nalban lake to the gate of Nicco Park. There it makes a U-turn through the median and
comes back on the other carriageway to Gate 1, where a second U-turn closes the lap. A race is one, two or three laps.

The road line, carriageways, side roads, water, metro viaduct and building footprints come from OpenStreetMap.
Models and the sky are built by Blender scripts in `tools/blender`; textures are painted in code. All of it is
packed into JavaScript, so the game makes no network requests.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the
Open Database License (ODbL). Google Street View was used only as something to look at; none of its images or data
are in the project. 262 of the roughly 2,440 buildings have the height, colour and kind of front seen
there (`src/tracks/data/street-view.js`). They are the ones that count from the road: as far as
Technopolis they and the landmarks make up roughly 92 per cent of the building front a driver sees ahead. Beyond it fewer are matched
one by one, because trees, walls and the two viaducts hide most of them. Heights were worked out from the angle of the
roof line, so they are good to a storey or two. Where trees or the viaduct hide a front, its height and colour are judged
from the little that shows. Their windows are still drawn from nine general patterns, not copied one by one, and the
buildings behind them, shop signs, adverts and single trees are typical of the area. OpenStreetMap lists no traffic
lights here, so signals are placed at the mapped junctions. The clock tower and painted gate at City Square, Viveka Tirtha, a petrol station (under an invented name), the long glass office behind it, the arched gate of the Animikha estate with the subway canopy beside it, the police
cabin and the garden at Eco Park Gate 1 are modelled one by one in `src/world/townPlaces.js`. The metro station beside Technopolis is
still a bare concrete frame, as in the pictures taken there.

The last 2.5 km, from Technopolis to Nicco Park, have their own places in `src/world/saltLakePlaces.js`: the row of small shops
and the painted garden walls after Technopolis, the blue pump houses, the sharp bend, the two metro stations of Sector V with
the truss and portals that carry both lines, the flyover, the station by the Nalban lake, the food stalls, and the white gate of
the amusement park with its forecourt, hawkers, coaster and waiting coaches. Shop, brand and company names are altered.

## Map 2: Darjeeling

Hill Cart Road, from the tea gardens up to Ghum and down into Darjeeling, beside the rails of the toy train. *Route* in the
menu offers two lengths:

- **Standard sprint**, 3.4 km: Ghum station, Batasia Loop, the bends hung with prayer flags, Darjeeling. About 112 seconds
  for a clean run, all of it level or downhill.
- **Endurance climb**, 6.3 km: starts at Margaret's Deck and climbs 112 m through the tea gardens to Ghum first. About four minutes.

The road drops 142 m from Ghum to the finish, and the gradient changes how the car drives: it gains speed more slowly uphill,
needs nearly half as much road again to stop on the steepest descent, and slides further there with the handbrake on.
The road is one-way for the race and nearly empty: three or four vehicles at a time, all going the way you go. They are jeep taxis, small vans,
the school van, the bus to Siliguri, painted lorries and motorcycles, with people in them. A steam train and a diesel train run on the rails, whistle, and cross the road at
four level crossings. They give way to nobody.

*Himalayan dawn* (pink light on the snow peaks, mist in the valley) exists only here, and so does the weather of the hills, each
with its own light and colour grade:

| Season | Weather | What it does |
| --- | --- | --- |
| Autumn | Clear sky, *Sea of clouds* | The snow peaks stand clear; cloud fills the valley below the road |
| Winter | *Winter frost*, *Snowfall* | White needles and roofs; snow settles on what is level, wheels press tracks into it |
| Spring | *Spring haze*, *Thunderstorm*, *Hailstorm* | Dust hides the peaks; lightning; hailstones lie on the road and roofs |
| Monsoon | *Misty mountain fog*, *Drizzle*, *Monsoon rain* | Fog banks and yellow fog lamps; water runs down the road and streams swell on the hillside |

*Cloudy* is there all year. *Changing* picks a season and goes through its weather in order.

What is real and what is not: the line of the road comes from OpenStreetMap, drawn at seven tenths of its length, widened, and
with its tightest bends opened out. About 15 km between Margaret's Hope and Ghum are left out. At Batasia it is the railway that turns
the full circle, not the road; here the road goes round with it. Heights are set by hand to suit the race. Street
View was used only to look at; houses are typical of the area and shop names are made up. Everything on this map is modelled and
painted in code, in `src/world/hill`.

Houses come in six ways of building seen along the road: plaster, white weatherboard, brown timber, concrete, the white colonial
kind and corrugated iron, with closed verandas, bay windows, balconies and pointed eaves (`facades.js`, `town.js`). Every window is
lit, curtained or dark by itself, up the hillside too. The skyline follows the Kangchenjunga range as seen from Darjeeling, from Jannu
to Siniolchu, at nearly twice its true height (`SKYLINE` in `panorama.js`); after dark the villages on the ridges below it light up.

## Play

**Download:** open the newest run under [Actions](https://github.com/SoumyoNawab8/KolkataRush/actions) and take `KolkataRush` from its
artifacts (signed in, while the repository is private). Unpack it and double-click the file.

**Offline:** `npm install`, then `npm run build`, writes `dist/KolkataRush.html`. It is the whole game in one file; double-click it.

**From source** (needs Node 18 or later, nothing to install):

```
npm start
```

Then open http://localhost:5173. The terminal also prints an address for phones on the same Wi-Fi.
Opening `index.html` directly does not work, because browsers block ES modules on `file://`.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Steer | A / D or left / right | Arrow buttons, bottom left |
| Gas, brake and reverse | W / S or up / down | Gas, Brake |
| Drift (handbrake) | Space | Drift |
| Nitro | Shift | Nitro (also holds the gas) |
| Camera: chase, cockpit, hood, bumper | C | Camera button |
| Lights on or off | L | Automatic |
| Indicators left, right | Q, E (also by themselves in a long turn) | Automatic |
| Horn | H | |
| Next weather | T | From the menu |
| Pause, restart, mute | P or Esc, R, M | Pause button; restart and sound are on its sheet |

**Controller:** plug one in and press any button; the game does nothing with controllers until then, and pauses if it is
unplugged during a race. Left stick steers, RT and LT are gas and brake, A nitro, B or RB drift, X lights, Y camera, LB horn,
D-pad indicators, Menu pause. PlayStation pads use the buttons in the same places. The stick or D-pad and A work the menus,
and pads that can rumble do so on hits and potholes.

Nitro refills slowly by itself, faster while drifting, and by a chunk for each near miss.
The best time and splits are kept in the browser's `localStorage`, separately for one, two and three laps and for each route in Darjeeling.

## Laps

In Kolkata, choose one, two or three laps under *Race* in the menu; three (47.8 km) is the default and the most. The start gantry is also the finish line, and
its banner announces the final lap and the finish. The HUD shows the lap you are on, and its route bar covers one lap.
Fuel and damage are balanced for 8 km of racing and wear more slowly the longer the race is (`LEG` in `src/main.js`).

Both U-turns are closed off with police barricades, and the traffic takes them too. The one at Nicco Park uses the opening in the
median that is there; the opening near Gate 1 is shut with barricades in Street View, and the game opens it for the race.
`turns` in `src/tracks/ecopark-niccopark.js` says where they are; `Loop` in `src/core/track.js` joins the two carriageways into one lap.

## Cars and rivals

Pick your car in the menu. All four are made up for this game: *Jhor*, a mid-engined coupe that is good at everything,
*Baghini*, a V12 wedge with a tigress's stripes, faster but with less grip, *Rajbari GT*, a two-tone grand tourer with the
highest top speed and the slowest start, and *Jonaki*, an electric hypercar that leaves the line first. Each keeps its own
paint. The other three race against you. Their shapes, lamps and handling are in `src/vehicle/designs.js`. Rivals drive with the same physics as you, look for a way
through the traffic, dent when hit and can be pushed around. When they get far ahead they ease off, and over the last 280 m
nobody waits. Your place and the gap to the next car are beside the clock.

## Traffic

On map 1 the traffic is what drives in Kolkata, modelled in Blender (`tools/blender/build_vehicles.py`): the yellow Ambassador taxi with
its chrome and blue stripe, the taller new yellow cab with the skyline along its doors, the blue state bus, the maroon minibus and the longer sky-blue private bus with their hand-painted noses, the
green and yellow auto with its driver, private hatchbacks in many colours, and motorcycles. A plainer model of each is drawn from
55 m on. Lettering, routes and number plates are made up. How many of each there are is in `src/vehicle/traffic.js`. The hill vehicles are in `src/vehicle/hillVehicles.js`.

## Damage

Every crash wears the car down; scrapes hardly count, about 20 full-speed crashes are the end of it in a race of one lap, 60 in one of three. From 80 per cent the
engine burns. At 100 per cent the car blows up and the race is over: the sheet says how far you got and what it costs.
The rivals can be wrecked in the same way. How fast it goes is one line, `wear` in `src/vehicle/damage.js`.

## Weather

*Clear sky*, *Cloudy*, *Fog*, *Rain*, *Kalboishakhi* (a dust front, then a thunderstorm with gusts that push the car) and
*Northern lights* (always at night). *Changing* moves from one to the next during the race. Wet roads have less grip.
With *Changing*, the order is shuffled for every race and the opening is always dry, by day or night. Looks and the order of changes are in `src/world/weather.js`.

## Crowds and road

About 2,100 people stand at the start, the checkpoints, Biswa Bangla Gate, both U-turns, the tea stalls and in small groups between
(`src/world/crowd.js`). They clap, wave, jump, film and hold placards as the car comes near, and what they call in Bengali
appears over their heads. Others walk along the footpaths, sit on the benches of the tea stalls, talk or look at their telephones; Darjeeling
has its own people, in jackets, Dhaka caps, chubas and monks' robes. Bodies are built in Blender (`tools/blender/build_people.py`), the twelve
faces, which blink, talk and smile, are painted in `src/world/faces.js`, and `src/world/figure.js` moves them. The same people drive and ride in the traffic and the trains. The clapping is made in code; the voices are recordings, packed into `src/core/cheer.data.js`:
13 Bengali voices from [Sarvam AI](https://www.sarvam.ai) (Bulbul), each saying all 12 cheers.

Hit things and they make fun of your driving instead; fall to third or fourth and they suggest you go home and play Ludo. These ten
jokes have no recordings yet, so for now they are only written on the screen: the command below adds the voices.

To record them again, for example after changing the phrases, you need a Sarvam API key of your own:

```
node tools/record_crowd.mjs
```

It asks for the key (hidden, and not saved), has every voice say each line of `src/core/cheer.phrases.js`, packs the
clips and builds the game again. Only those lines are sent. That is about 1,600 letters, some 5 rupees at the December 2026
price; clips already in `tools/voices` are kept, so delete those you want anew. These are computer voices modelled on people. For real ones, put your own recordings in `tools/voices`, named
`<line number from 0>-<name>.mp3` (or `.wav`, `.m4a`, `.ogg`), and run `node tools/record_crowd.mjs --pack`. With ffmpeg
installed the clips are trimmed and evened out. `src/core/cheer.js` turns them into groups of three to six people shouting
almost together, with a faint murmur behind them. A group calls at most once as the car goes by, some not at all, at least fifteen
seconds pass between calls, and none is repeated until all of its kind have been heard (`crowd()` in `src/core/audio.js`).

The road has cracks, tar repairs, manholes, gutter grates, rubber marks and potholes that jolt the car (`src/world/roadWear.js`).
In rain, water stands where the road's shader shows it; `puddle()` in `src/world/shading.js` works out the same places for the
wheels. In the deeper ones they throw up sheets of spray and drops (`src/core/splash.js`), with a splash or a wash to hear, both
made in code. So does a pothole full of water.

## Damage

Railings, cones, drums, hoardings, planters, barricades, lamp posts and signal poles break; the list with their weight and
price is `KINDS` in `src/world/breakables.js`. Buildings, trees, viaduct piers and the concrete kerb walls do not.

The car dents where it is struck, loses lamps, mirrors and the rear wing, cracks its windscreen, smokes, pulls to one side
and loses power (`src/vehicle/damage.js`). Traffic dents too, and badly hit cars stop with their hazard lamps on.
Motorcyclists move over as you come up behind them and are never knocked down.
Restarting repairs everything. The finish sheet shows the damage and a repair bill in made-up rupees.

## Cockpit

Press C for the driver's seat (`src/vehicle/cockpit.js`). Live parts: steering wheel, rev counter, speedometer, gear, fuel,
temperature, nitro, warning lamps, indicators, wipers, rain and cracks on the windscreen, mirrors, and a centre screen with
the map, damage and weather.

## Graphics

Three kinds of light: *Hazy day* (the default, modelled on the winter haze in Street View), *Golden hour* and *Night*.

*Auto* times frames for one to three seconds while loading, or when it is chosen in the menu, and picks a tier from that. A
graphics chip that was idling needs that long to reach full speed.

Every tier aims for sixty frames a second. When a machine falls behind, the game first gives up a little sharpness. High
and Ultra then give up extras in four steps (`EASE` in `src/core/view.js`): reflections take turns instead of being redrawn
in every frame, then see less far, then distant trees, people and shadows get simpler, down to Medium's reach. What stays is the
tier's finer ambient occlusion, mist, motion blur, sky, planting and traffic. Medium has two such steps. In *Auto* a tier is dropped if that
is not enough. Another tier needs other shaders, and building those takes a few seconds, so a machine that starts with everything
trimmed builds them while loading. One that did not keeps its tier until the race is over and gives up sharpness instead.
The table shows each tier with nothing given up.

| Tier | Pixel ratio cap | Shadows | Mirror for road and water | Street in glass and paint | AO, volumetric mist, motion blur, bloom, grade | Scenery |
| --- | --- | --- | --- | --- | --- | --- |
| Ultra | 2 | 4096, soft | Three-quarter size, 700 m | Live, 512 px | Most samples | Full, detailed trees and people further out |
| High | 2 | 2048, soft | Half size, 420 m | Live, 256 px | Full | Full |
| Medium | 1.25 | 1024, soft | Quarter size, 200 m | Live, 128 px | Fewer samples | 70% |
| Low | 1 | Contact shadow only (Darjeeling: 1024, soft) | No (Darjeeling: quarter size, 90 m, on wet roads) | Sky and a painted skyline | No (tone mapping only) | 42% |

These figures were taken before the map went on from Technopolis to Nicco Park and back, and before the traffic was remodelled.
Full laps driven by the autopilot on a laptop with Intel Iris Xe graphics in a 958 x 842 window, where *Auto* picks High.
High and Ultra had given up all four steps of extras here:

| Tier | Light | View | Average | Slowest 5% of frames | Resolution |
| --- | --- | --- | --- | --- | --- |
| Low | Day, clear | Driver | 133 fps | over 11 ms | 100% |
| Medium | Night, rain | Driver | 66 fps | over 23 ms | 60% |
| High (Auto) | Night, changing | Driver | 67 fps | over 20 ms | 60-80% |
| High | Day, kalboishakhi | Driver | 68 fps | over 20 ms | 60-80% |
| High | Night, clear | Chase | 66 fps | over 23 ms | 60-92% |
| Ultra | Night, rain | Driver | 68 fps | over 20 ms | 60-70% |
| Ultra | Day, clear | Chase | 68 fps | over 22 ms | 72-96% |

The same laptop at full screen (1920 x 1080), with *Auto*. *Auto* picks Medium for the Intel chip there and trims its far
detail and edge smoothing.

| Chip | Light and weather | View | Average | Slowest 5% of frames | What *Auto* did |
| --- | --- | --- | --- | --- | --- |
| Intel Iris Xe | Night, rain | Chase | 62 fps | over 23 ms | stayed on Medium |
| Intel Iris Xe | Day, clear | Driver | 70 fps | over 22 ms | stayed on Medium |
| NVIDIA RTX 3050 Laptop | Night, rain | Chase | 69 fps | over 27 ms | High, giving up extras as the chip got hot |
| NVIDIA RTX 3050 Laptop | Day, clear | Driver | 62 fps | over 20 ms | Medium, still hot from the lap before |

The Intel laps ran in a visible window, the NVIDIA ones in a hidden browser, which is slower. The NVIDIA chip reached 90 C and
slowed itself down, so it could not show what it can do cool: Ultra chosen by hand gave 45 fps. No desktop graphics card has been tested. Browsers on such a laptop usually pick the Intel chip by themselves.

Where each effect lives: weathering noise, wetness, leaf translucency and soft shadows in `src/world/shading.js`;
the road mirror and the live cube map of the street in `src/core/reflection.js`, sampled by glass and paint in
`src/world/shading.js`; painted building facades in `src/world/facades.js`, and their balconies, ledges and parapets in
`footprints()` in `src/world/kit.js`; everything after the scene is drawn in `src/core/post.js`; dust, leaves and
drizzle in `src/core/ambient.js`; street lamps, their pools of light and shadows in `src/world/lampLight.js`; trees at three
levels of detail in `src/world/forest.js`; lying snow, frost, hail and running water in `src/world/hill/cover.js`; sky, sun and the look of each time of day (`TIMES`) in `src/world/sky.js`.

## Code map

```
index.html, style.css     page, menu, HUD, touch pad
src/main.js               game loop and race states
src/core/                 track maths, input, audio, camera, effects, renderer and quality tiers
src/vehicle/              car physics (TUNING at the top), car model, cockpit, damage, traffic
src/world/                weather, breakable objects, textures, materials, shading, sky, Blender models, instancing, landmarks, and the CityKit
src/world/hill/           Darjeeling: hillside, streams and birds (nature.js), town, walls and windows (facades.js), shops, street furniture, landmarks, toy trains, snow peaks
src/tracks/               one file per map, with survey data in data/
src/ui/                   screens, HUD, minimap
vendor/three.js           Three.js r188, bundled locally
tools/                    dev server, build script, crowd recorder, autopilot for testing
tools/map/                turns an OpenStreetMap extract into a map file
tools/blender/            builds the models and the sky
```

## Add a map

1. Export the OpenStreetMap ways around the road as Overpass JSON. `tools/map/build_map.py` turns that into a file like
   `src/tracks/data/new-town.js`. It is written for this corridor, so set the way ids and origin at the top of
   the script for a new road.
2. Copy `src/tracks/ecopark-niccopark.js`; change the data import, `id`, `name`, `checkpoints` and `landmarks`.
3. In `build(kit)`, dress the route with the kit. New landmarks go in `src/world/landmarks.js`.
4. Add it to `TRACKS` in `src/tracks/index.js`. The menu then offers it; `short` is the name on its button.

For a road from one place to another instead of a circuit, copy `src/tracks/darjeeling.js`: it has a single line, `heights` along it and
`routes` with a start and a finish each (`src/core/openTrack.js`). Its line was made by `tools/map/build_hill_road.py`.

The road mesh, barriers, traffic, minimap and progress bar all follow from the track file. To lengthen a map, as was done here with
`tools/map/build_nicco.py`, make a second data file that starts where the first one ends and put them together with
`joinMaps` in `src/tracks/data/join.js`.

## Publish

Every push to `main` builds the game and keeps the file with that run for 30 days (`.github/workflows/pages.yml`). It also goes
to GitHub Pages if the repository has that switched on.

## Rebuild

Needed only after changing the source:

```
npm install
npm run build
```

`npm run vendor` regenerates `vendor/three.js`. The models, sky, trees, people and traffic need Blender 5 (`blender` is its executable):

```
blender -b -P tools/blender/build_models.py
blender -b -P tools/blender/build_sky.py
blender -b -P tools/blender/build_foliage.py
blender -b -P tools/blender/build_trees.py
blender -b -P tools/blender/build_people.py
blender -b -P tools/blender/build_vehicles.py
```

To test a route, open `http://localhost:5173/?debug` and run this in the console:

```js
(await import('/tools/autopilot.js')).attach(rush)
```
