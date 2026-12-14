# Loop Rocket

A 3D toy-car track game that runs in the browser. Charge the spring launcher, send the car through two spinning-wheel boosters and around a vertical loop, then try to stop it on the yellow PARK box.

- Too slow and the car falls off the top of the loop.
- Too fast and it flips over the wall at the end.
- Stop right on the line for a bullseye and three stars.

## How to play

Hold **Hold to launch** (or Space) to charge. The power bar swings up and down, so let go at the right moment. A white tick marks your last launch so you can adjust.

- **View** switches between chase, wide and driver cameras (C key)
- **Reset** puts the car back on the launcher (R key)
- **Sound** turns the sound effects on or off (M key)

Works on phone and tablet by touch, and on a computer or TV with mouse or keyboard.

## Files

- `index.html` is the whole game in one page (three.js loads from a CDN).
- `src/core.js` builds the track from a list of pieces and runs the car physics. It has no three.js in it, so it can run in Node for tuning.
- `src/game.js` draws the scene, handles controls, cameras and sound.
- `src/shell.html` is the page around the game.
- `python3 src/build.py` joins the three into `index.html`.

The track is the `DEFAULT_TRACK` list in `src/core.js` (straights, turns, ramps, loops, booster and brake zones), so a track builder or race mode can make new lists.
