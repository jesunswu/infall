# INFALL

[Download the offline player](https://github.com/jesunswu/infall/raw/refs/heads/main/INFALL.html) · [中文说明](README.zh-CN.md) · [导出说明](EXPORT.zh-CN.md)

![INFALL showing three trajectories and two viewpoints](cover.jpg)

Open `INFALL.html` in Chrome or Edge with hardware acceleration enabled. Choose one of the six options, then press **Play**. The first play requests full screen. The picture, motion and stereo sound are generated locally. Headphones and a landscape display work well. Start with low volume.

| Scene | Astronaut POV | Cinematic View | Film | End screen |
| --- | --- | --- | --- | --- |
| Classic · 1 million M☉ · 34 Rs | `classic-astro` | `classic-cinema` | 01:20 | 01:20 |
| 4 million M☉ · 10 Rs | `10rs-astro` | `10rs-cinema` | 14:05.236 | 14:08 |
| 4 million M☉ · 34 Rs | `34rs-astro` | `34rs-cinema` | 01:27:36.366 | 01:27:39 |

**10 Rs · Astronaut POV** is selected on first launch. A hand passes in front of a small group of stars. Later, one breath and a movement of the fingers continue across the horizon. The helmet mix contains breathing, the air supply, a pulse and equipment contact. **Cinematic View** uses a separate stabilized camera and an original synthesized score. The full fall takes a further 4,411.129888 seconds to reach the same physical point. Both views share the orbit. Classic preserves the original time-compressed 80-second edit and its two soundtracks.

## Watching

**Free look** is on by default. Drag with a mouse or a finger to look around, even on a paused frame. **C** eases the view back to the original shot. Choose **Guided** in settings to lock the camera. The trajectory and speed of the falling body are independent of where you look.

In **Cinematic View**, turn all the way around and tilt up or down by up to 89°. In **Astronaut POV**, the helmet limits the combined scripted and manual turn to 60° either side, 32° up and 38° down. Your arms stay with your body. Seeking and pausing keep your angle. Play from the menu, replay or select a different scene to start centered.

Press **S** to select **Playback speed**. The options are 0.25×, 0.5×, 1× (default), 1.5×, 2×, 4× and 8×. The player shows the adjusted runtime of the film, excluding the silent hold. Sound and pitch follow the selected rate. The timeline still reads source time. The camera preference and rate last until you reload the player.

| Control | Action |
| --- | --- |
| Arrow keys in the selector | Choose scene and viewpoint |
| Play, click the picture or Space during playback | Start, pause or resume |
| Drag, or I / J / K / L | Look up / left / down / right |
| C or Recenter | Return to the original camera angle |
| [ / ] / 1 | Slower / faster / normal speed |
| H / R | Return to selection / replay |
| F / M / S | Full screen / mute / settings |
| Left or right during playback | Seek by five seconds |
| Comma or period | Step by one frame at the selected export rate |

Pause to use the timeline. The proper-time films have markers for the photon sphere and horizon. The long films add a marker for the 10 Rs crossing. Controls and credits stay outside exported frames. The Bitcoin address and QR code at the end are optional. The player never connects to a wallet.

**Ultra 4K** renders 3840 × 2160 at 16∶9 and uses a comparable pixel budget on other displays. **High** caps at 2560 × 1440. **Adaptive** varies resolution and sampling to target 60 fps. The actual rate depends on the GPU. A slower renderer still follows the audio clock.

## What the model represents

The four proper-time films describe one idealized, nonrotating, uncharged 4 million solar mass black hole. The falling test body follows a [Schwarzschild geodesic](https://sites.science.oregonstate.edu/physics/coursewikis/GGR/book/ggr/orbits) with E = 1 and dimensionless specific angular momentum 1.16. At 1×, one second on the observer's clock takes one second in playback. The Classic mass is a scene label. Its timing is artistic.

- `orbit.js` integrates proper time, orbital angle, parallel transport and advanced time in double precision. `modes.js` supplies the six clocks. The new camera has a fixed 68° vertical field at 16∶9. External light [can still reach an infalling observer](https://arxiv.org/abs/0903.4717) inside the horizon. Filming continues for 20.362950 seconds to 0.1 rg.
- `geodesic.js`, `delay.js` and `ray.glsl` trace light back from the moving camera, including turning points and emission times. [Ray tables and beam filtering](https://arxiv.org/abs/2010.08735) resolve the critical region. Gas emission and absorption accumulate along the ray. The spectrum uses three visible greybody bands with a shifted temperature following [invariance of specific intensity divided by frequency cubed](https://academic.oup.com/mnras/article/442/1/121/1234820).
- `proper.js`, `properBody.js`, `glove.js`, `suit.js` and `visor.glsl` coordinate the camera, local lighting, visor, arm rig and glove contact. The suit's elastic response is an interpretation based on [tidal axes](https://arxiv.org/pdf/astro-ph/9907365) and [geodesic deviation](https://arxiv.org/pdf/2312.00557). The cut is a narrative choice. Gref measures differential acceleration across 1.8 m.
- `events.js` and `longAudio.js` schedule deterministic 48 kHz stereo audio in half-second blocks. Playback and export share the mixer. The final silence belongs to the player. The two classic tracks remain in `audio.js`.

This is an idealized film. Plasma turbulence, spectral response, star field, exposure, suit material and touch are approximations. The calculation omits propulsion, gas drag, radiation injury and the self-gravity of the flow. It makes no claim about the measured appearance of Sagittarius A* or human survival.

## Build, verify and export

The bundled player runs without installing anything. For source work use Node.js 22, npm and Chrome or Edge.

```sh
npm ci
npm test
npm run build
node export.mjs --mode 34rs-cinema --wav --estimate
node export.mjs --mode 10rs-astro --start 49452 --end 49560 --out contact --wav-range
```

The build writes identical `INFALL.html` and `index.html` files. Tests check both clocks, the conserved quantities, angular diameters, transport, light propagation and rig geometry. Set the URL fragment to `#studio` for the clean render API. Use `window.studio.modes()`, `state(seconds,modeId)`, `frame({modeId,time})`, `wav({modeId,startSample,count})` and `pcm({modeId,startSample,count})` on that object. For a classic export, a legacy `view` of `astronaut` or `original` is still accepted.

A single PNG from the settings panel includes your current viewing angle. Image sequences and WAV files use the original shot at 1×. To render a custom turn, supply a local rotation in radians for each frame, for example `studio.frame({modeId:'10rs-astro', time:119.64, direction:{yaw:-0.4, pitch:-0.2}})`. Positive yaw turns right and positive pitch tilts up.

New exports default to 4K, 60 fps, 16 spatial and temporal samples per pixel and a half-frame exposure. Set `--samples 64` for reference frames, or `--width 7680 --height 4320` for native 8K on compatible hardware. The script streams PNGs and PCM WAV to disk. Ranges include the start and exclude the end. Keep the settings file and rerun a command to resume. A full 34 Rs master has 315,382 frames. Estimate space before exporting. Press **S** in the player for interactive exports.
