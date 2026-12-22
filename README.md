# INFALL

An 80-second continuous fall into a supermassive black hole. Each frame is rendered in your browser with Three.js, WebGL 2 and custom GLSL.

![INFALL opening screen with two views of the same fall](cover.jpg)

[Download the standalone player](https://github.com/jesunswu/infall/raw/refs/heads/main/index.html) · [中文说明](README.zh-CN.md)

Open `index.html` in Chrome or Edge with hardware acceleration enabled. The player includes its own code, shaders and audio synthesis. It runs offline. Headphones and a landscape display work well. Start at low volume as the bass builds during the fall.

## Choose a view

- **Astronaut POV** puts you inside the helmet. Glances, a failed grasp, a reflex to shield your eyes and a sudden breath hold share a timeline with the suit audio.
- **Cinematic View** follows the same orbit with an unobstructed lens. The soundtrack keeps the low resonances and the rising Shepard tone.

Hover over either play button to preview the view. Click to start the fall from the beginning. The first click requests full screen. Controls disappear during playback. At the end, replay the current view, try the other one, visit GitHub or leave an optional Bitcoin tip.

| Control | Action |
| --- | --- |
| Click or Space | Play or pause |
| H | Choose a view |
| R | Restart the current view |
| F | Toggle full screen |
| M | Mute or unmute |
| S | Quality and export |
| Left or right arrow | Seek by five seconds |
| Comma or period | Step by one frame at 24 fps |

**Ultra 4K is the default.** It renders at 3840 × 2160 on a 16∶9 screen. Other aspect ratios use a similar pixel budget. This mode is GPU intensive. Choose Adaptive for a 60 fps target with dynamic resolution, or High for up to 2560 × 1440.

## Render and sound

The camera follows a plunging timelike orbit in Schwarzschild spacetime. The shot remaps elapsed time for cinema. A freely falling frame remains regular as the camera passes the photon sphere at 62 seconds and crosses the event horizon at 69 seconds.

- `shot.js` and `geodesic.js` compute the orbit, observer motion and null geodesics. The integrator samples both sides of the critical angle more densely.
- `ray.glsl` traces each viewing direction through the disk, evaluates relativistic shifts and accumulates radiance along the incoming and outgoing ray branches. `plasma.glsl` and `sky.js` produce the turbulent gas and star field.
- `renderer.js` integrates multiple shutter samples in floating-point HDR. `finish.js` applies multiscale bloom, an ACES-style curve and film grain.
- `suit.js`, `sleeve.js`, `glove.js` and `visor.glsl` build the local suit, articulate the hands and shade the visor. `observer.js`, `vitals.js` and `audio.js` synchronize the physical gestures and sound.

The model assumes a non-rotating black hole. Plasma turbulence, scattering, the suit lighting, the sensation of time and the final tidal stretching are artistic approximations. The soundtrack represents the subjective experience of the fall.

## Build and export

The bundled player is ready to use. To modify the source, install Node.js 22 and run the following in the project folder.

```sh
npm ci
npm test
npm run build
```

Tests cover the camera frame, conserved orbit quantities, ray integration, view selection and suit poses. Rebuilding generates `index.html`, including the tip QR code from the single address in `shell.html`. No wallet connection or transaction is initiated by the player.

In the player, press **S** to save a 4K PNG or the selected view's stereo WAV. The sequence exporter needs a browser that supports directory access. For scripted exports install Chrome or Edge and use the commands below.

```sh
# Three test frames at 720p, beginning at 30 seconds
node export.mjs --out test-frames --view original --start 720 --end 723 --width 1280 --height 720 --samples 2

# Full 4K sequences and 48 kHz stereo audio
node export.mjs --view astronaut --out astronaut-frames --wav
node export.mjs --view original --out cinematic-frames --wav
```

The defaults are 24 fps and 16 samples per frame. A full sequence contains 1,920 tone-mapped sRGB PNGs and can use tens of gigabytes. The end frame is exclusive. Rerun the same command to resume. Use a separate output directory for each view, build and render configuration. Run `node export.mjs --help` for all options.

## Further reading

- [Real-time High-Quality Rendering of Non-Rotating Black Holes](https://arxiv.org/abs/2010.08735)
- [Black hole shadow in the view of freely falling observers](https://arxiv.org/abs/1911.02190)
- [NASA spacewalk spacesuit basics](https://www.nasa.gov/centers-and-facilities/johnson/spacewalk-spacesuit-basics/)
