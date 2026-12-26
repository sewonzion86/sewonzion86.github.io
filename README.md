# Play with my engineering projects

**[sewonzion86.github.io](https://sewonzion86.github.io)**

[![tests](https://github.com/sewonzion86/sewonzion86.github.io/actions/workflows/tests.yml/badge.svg)](https://github.com/sewonzion86/sewonzion86.github.io/actions/workflows/tests.yml)

[![A lander above the surface of Titan](images/share.jpg)](https://sewonzion86.github.io)

A web page where you can fly, bend and take apart what I build. It runs in the browser, on a phone too.

| What you can do | The project behind it |
|---|---|
| Land on Titan by hand, against my autopilot, or with one engine off | [Titan lander](https://github.com/sewonzion86/Titan-GNC-TVC) |
| Launch a rocket and switch its steering off | [Mini rocket](https://github.com/sewonzion86/Mini-Rocket-TVC-Recovery) |
| Draw in a supersonic wind tunnel | [Inlet at Mach 5](https://github.com/sewonzion86/mach5-inlet) |
| Bend a wing and watch the pressure change | [Airfoil panel method](https://github.com/sewonzion86/airfoil-panel-method) |
| Send a quadcopter to a point, then push it | [Quadcopter and hexacopter](https://github.com/sewonzion86/multirotor-flight-dynamics) |
| Take seven machines apart and cut them open | [CAD models](https://github.com/sewonzion86/cad-models) |

## Titan score board

Fly the lander on the page and press "Put me on the score board". This opens an issue with your flight code. GitHub then flies your landing again with the same physics, answers you and updates this table. Nobody can type in a score. A flight counts only in the wind of the page, and only for the pilot who flew it first.

<!-- board -->
| Place | Pilot | Touchdown | Points |
|---:|---|---:|---:|
| 1 | My autopilot | 1.0 m/s | 825 |
<!-- end -->

## Is the physics real?

Yes, but simpler than in the projects themselves. The lander and the rocket fly in a plane here, with perfect sensors. The equations and the numbers are the same, and the tests compare them:

| Check | This page | Reference |
|---|---:|---:|
| Autopilot touchdown on Titan | 1.0 m/s | 1.0 m/s in the full model |
| Highest point of the rocket | 242 m | 243 m in the full model |
| Shock wave on a 15° wedge at Mach 3 | 32.2° | 32.2° from exact theory |
| Lift coefficient of NACA 2412 at 4° | 0.7355 | 0.7355 in the Python version |
| Quadcopter position after 10 s | 43.7 m | 43.7 m in the Python version |

The wind tunnel solves the Euler equations of a gas without friction, on up to 36,000 cells, several times per picture. It shows shock waves well. It cannot show the thin layer of slow air on a wall.

## Run it on your computer

```
git clone https://github.com/sewonzion86/sewonzion86.github.io
cd sewonzion86.github.io
python -m http.server
node --test test/*.test.mjs
```

Then open `http://localhost:8000`. There is nothing to install or build.

| Folder | What is in it |
|---|---|
| `app/` | The scenes. Files that end in `-physics`, `-theory` or `-solver` hold the science |
| `models/` | The CAD assemblies, with every part separate |
| `tools/score.mjs` | Flies a landing again and updates the score board |
| `test/` | Twelve checks against theory, the Python projects and cheating |

The 3D view uses [three.js](https://threejs.org) (MIT licence). The typeface is [Barlow](https://github.com/jpt/barlow) (Open Font License).

Ideas and problems are welcome in the [issues](https://github.com/sewonzion86/sewonzion86.github.io/issues/new/choose).

Sewon Zion S, B.E. Aeronautical Engineering. More projects: [github.com/sewonzion86](https://github.com/sewonzion86)
