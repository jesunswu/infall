# INFALL

[Download the offline player](https://github.com/jesunswu/infall/raw/refs/heads/main/INFALL.html) · [中文说明](README.zh-CN.md) · [Frame export](EXPORT.zh-CN.md)

![INFALL main menu with The Last EVA and Orbit Lab](cover.jpg)

A first-person fall into a black hole, rendered in real time with Three.js, WebGL 2 and custom GLSL. Open **INFALL.html** in desktop Chrome or Edge with hardware acceleration. Everything needed for playback is in the file. Start with low headphone volume.

### Choose a flight

- **Play The Last EVA** starts an interactive spacewalk. Clip in, test the gate, signal, vent the airlock and reach the service bay. Work through the repair before the countdown expires. Ignition follows the last return transfer. Catch the handrail, then use the remaining thruster propellant and try to contact the ship.
- **Orbit Lab** lets you design a trajectory with a live three-dimensional orbit and first-person preview. Select a metric, start at 10 or 34 Schwarzschild radii, then adjust the local angular speed, inclination and phase. Start near the capture boundary to compare a plunging orbit and a flyby. Save the parameters to repeat a flight.
- **Custom Flight** applies the orbit solver to the ship and the EVA. The separation impulse, rail catch and later thrust change the astronaut's trajectory. **Director replay** plays a recorded sequence of commands. **Load replay** opens saved flight data.
- **Astronaut POV** and **Cinematic View** offer standalone falls. Choose Schwarzschild or Kerr with dimensionless spin 0.90. The 80-second Classic is a time-compressed Schwarzschild flight. The longer flights use the falling observer's proper time.

### Controls

| Key | Action |
|---|---|
| Drag, C, B | Look around, recenter, look back in EVA |
| E, G | Use the highlighted part, catch the rail |
| X, A, T | Dampen spin, aim at the airlock, thrust |
| N, Y, V | Helmet light, radio, signal flash |
| Z | Hide or restore mission controls |
| Space, S | Pause or resume, open quality and speed settings |
| F, M, H, R | Full screen, mute, return home, restart |

**Fidelity** keeps cabin and suit detail at display resolution within a 4K pixel budget, with an independent sampling budget for the distant sky in EVA. **Adaptive** prioritizes playback speed. **Ultra 4K** fixes the whole frame at a 4K pixel budget. Actual frame rates depend on the GPU. Drag to inspect a paused frame.

### Simulation and limits

The orbit solver integrates the fall in proper time. The camera traces light in the moving observer's frame, including the continuing view outside the outer horizon. The ship and suit use local three-dimensional geometry, moving joints, depth-tested materials and filtered sky illumination. Accretion flow, visor response, cabin reflections and human movements are approximations. The sound is a subjective score.

In **Orbit Lab**, the gas emits between 6.2 and 40 M. A ray can pass through nearby plasma before falling into the black hole. When you cross the disc, this light can appear in front of the shadow. Inside the inner edge, light from the far side can still curve around the shadow. The laboratory uses a thin emitting layer and a diffuse atmosphere. Both the temperature and the opacity are model parameters.

Look around the airlock to see the inboard hatch, gas regulators, suit couplings and return filters. The electronic differential pressure display tracks the mechanical gauge as the outboard door vents and releases its locks. The tether gate and vent switch have separate controls. Two transfer grips ride in wall-mounted bearings. The wrist display tracks mission time and thrust reserve.

Select **Ignition** in **Director replay** to follow the failure. A starter gas line ruptures at **SUPPLY**. Hot gas pressurizes the damaged return branch until the **RELIEF** membrane splits open near A-17. The jet loads the suit after the seal opens. A successful rail catch absorbs part of the impulse. The pressure model uses a lumped filling and discharge curve with impulse calibrated to the existing flights. Combustion and gas flow are approximations.

### Build and check

Node.js 22 and npm are required for source work only. The root directory contains the application modules and shaders. The build writes matching **INFALL.html** and **index.html** files.

```sh
npm ci
npm run build
npm test
npm run test:classic
npm run test:pose
npm run test:disk
node export.mjs --help
node export.mjs --mode kerr-eva --estimate
```

The disk test requires Chrome and compares WebGL visibility with a separate CPU ray tracer. The other tests check event timing, release trajectories, handrail clearance and pose continuity. For saved flight exports, pass the matching JSON to the exporter. Settings and end credits stay out of exported frames. Optional tips use a locally generated Bitcoin QR code. The player never connects to a wallet.
