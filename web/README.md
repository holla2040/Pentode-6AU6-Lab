# The 6AU6 pentode sims

Four interactive simulations in the browser: three.js for the tube and bench,
Canvas2D for the instruments, no install and no build step.

**▶ [Run it without cloning anything](https://holla2040.github.io/Pentode-6AU6-Lab/)**

Run `~/bin/md 7826` or another static HTTP server from the repository root.
Open [the lab](http://localhost:7826/web/index.html). Three.js 0.185.1
and the three required addons ship under `vendor/three` with their MIT license.

Pick a simulation from the dropdown, or deep-link with `#pentode`, `#amp`,
`#cb`, `#curves`.

## Why this exists

This started as a Blender project (still in
[`../blender-legacy/`](../blender-legacy/README.md), no longer maintained).
Getting a student to a simulation used to cost: install Blender, open a
`.blend`, find the Text Editor, press Run Script, press **N**, find the tab,
then wait about a minute for the amplifier builds to settle. Now it costs a
click.

## If you are editing these files

Browsers cache ES modules hard and `http.server` sends no cache headers, so
your changes may not reach the page. Either hard-reload (Ctrl+Shift+R), or
serve with caching off:

```python
import functools, http.server, socketserver
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()
socketserver.TCPServer.allow_reuse_address = True
socketserver.TCPServer(("", 8000),
    functools.partial(H, directory="web")).serve_forever()
```

Note too that switching sims by hash alone (`#amp` → `#cb`) does **not** reload
the document — the app handles that with a `hashchange` listener, but your
edits will not be picked up that way.

## Files

| File | What | three.js? |
|---|---|---|
| `engine.js` | particle physics, RNG, the three circuit solvers | **no** |
| `selfcheck.js` | five physics regression suites | **no** |
| `tube.js` | tube geometry, materials, lights, cameras | yes |
| `bench.js` | worktop, instrument placement and cables | yes |
| `hardware.js` | shared materials and geometry helpers | yes |
| `instruments.js` | CRTs, generator and analog supply | yes |
| `layout.js` | socket pins, footprints and trace paths | no |
| `layout.check.js` | socket and routing regression checks | no |
| `circuit.js` | board, components, socket and copper artwork | yes |
| `main.js` | boot, control panel, fixed-step loop | yes |
| `index.html` | page, import map, panel markup | — |
| `pyref.py` | dev tool: runs the **original** Blender scripts headless | — |

`engine.js` and `selfcheck.js` import nothing at all. That is the whole point:
the physics runs under Node with no browser and no graphics stack, which is
where the porting risk lived.

## Verifying the physics

```
node web/selfcheck.js            # the port          (~39 s, five suites)
python3 -B web/pyref.py          # the Blender code  (~87 s, four suites)
```

`pyref.py` stubs `bpy`/`bmesh`/`mathutils` and runs the four **unmodified**
`*_sim.py` files, so the reference is the real thing rather than a
transcription of it. Its `pentode` numbers were checked against actual Blender
5.2 (`blender -b`) and match exactly.

Neither engine can match the other bit-for-bit — numpy's PCG64 and the port's
mulberry32 are different streams — so agreement is judged on values, with
`SEED=n` available on both to compare distributions rather than single samples.

Measured agreement, 1500-frame average at a fixed operating point:

| | Ip | Ig2 | cloud | Ig2/Ip |
|---|---|---|---|---|
| Python | 8.633 mA | 2.443 mA | 522 | 0.2830 |
| JS | 8.651 mA | 2.439 mA | 522 | 0.2819 |
| difference | +0.21 % | −0.16 % | 0 % | −0.39 % |

The screen-capture ratio stays inside the 0.27–0.31 band that `G2.cap = 0.0095`
was tuned to hit against `docs/6AU6A.pdf` pages 3–4, so the datasheet
calibration survives the port. Per-suite selfcheck numbers vary by more than
this because they are short runs from a cold cathode; over five seeds each, the
two implementations' distributions overlap on every metric.

`selfcheck.js` adds a fifth suite the Blender build never had — `breathe`,
which pins down the phenomenon
[`../blender-legacy/amplifier-plate-characteristics/README.md`](../blender-legacy/amplifier-plate-characteristics/README.md)
calls this project's original contribution: with the screen bypass out, the
plate-characteristic family **expands as well as compresses**.

| | rest (unbyp / byp) | driven low | driven high | bypassed span |
|---|---|---|---|---|
| Python | 138.2 / 136.7 V | 104.0 V | 156.2 V | 0.3 V |
| JS | 138.2 / 134.9 V | 108.4 V | 159.2 V | 0.3 V |

Both breathe ~50 V two-way around a ~138 V rest, and both park dead still near
the middle of that excursion once the capacitor is in.

## URL parameters

Any control can be set from the query string, so a lesson links at its exact
settings. Booleans take `0`/`1`.

```
?vg2=150&vp=60&sup=0#pentode      the tetrode kink
?view=TOP#pentode                 cross-section down the axis
?rg2=1000&sigAmp=2&g2Bypass=0#curves   deep screen breathing
?warm=0#curves                    watch it settle from cold instead
```

`view` takes `TOP`, `INSIDE`, `OVER`, `BENCH`. `warm` overrides how many frames
run before the first paint — the amplifier builds default to several hundred so
the calibration and the bypass capacitors have settled by the time you look.

## Inspecting the bench

The instruments are original designs inspired by 1950s and early 1960s equipment.
Click a cabinet in Bench to read its face. Close-ups hide the board and leads.
The supply reads B+ and the sum of plate and screen currents, with a 10 mA
full-scale limit. The tracer plots the simulated characteristic family directly.
The dashed line is the load line, the ring marks the reference point and the
bright dot follows the signal. The side panel controls the simulation.

**Board** shows the populated stage. **Wiring** looks through it from above,
with the key gap at the top. The [GE basing diagram](../docs/6AU6A.pdf) on
page 1 looks from below, so the pin sequence is mirrored here.

| Pin | Connection |
|---|---|
| 1 | Control grid, input and TP1 |
| 2 | Suppressor and internal shield, jumper to common |
| 3, 4 | Heater terminals |
| 5 | Plate, RL and TP2 |
| 6 | Screen, RG2 and optional CG2 |
| 7 | Cathode, RK and optional CK in Cathode bias, link to common otherwise |

Solid traces show upper copper. The dashed common return is on the underside.
The bypass and suppressor switches change the fitted parts and diagram.
The cutaway, enlarged electrode spacing and suppressor toggle illustrate the
simulation. This layout has no fabrication or electrical clearance validation.
Run `node web/layout.check.js` from the repository root to check the pin order,
pad connections, branch continuity and same-layer trace intersections.

## Notes

- The sim is stateful. Use **Reset**, not reload, and expect it to keep
  running while you drag sliders — that is the point.
- Physics is locked to 24 Hz by a fixed-step accumulator no matter the display
  rate. Every tuned constant in `engine.js` is per *frame*: `IP_ALPHA`,
  `K_ALPHA`, `D15_DELAY = 24`, `SCOPE_N` ("2 cycles at 0.25 Hz, 24 fps").
  Stepping at requestAnimationFrame rate would silently change all of them.
