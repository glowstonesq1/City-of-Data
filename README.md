# Mumbai Unlocked

**[Play it in your browser](https://glowstonesq1.github.io/City-of-Data/)** · [Download for Mac](https://github.com/glowstonesq1/City-of-Data/releases/latest)

An open-world game about living in Mumbai. Twelve people, nine neighbourhoods, one monsoon. Run for the bus with Aarav, walk home with Ira,
stock a shop before the rain with Prakash Kaka, or ignore all of them and eat a vada pav on a terrace. Some of what you run into quietly works on
real algorithms, and the in-game phone explains them if you ask.

This is an early preview. The browser version downloads about 100 MB the first time and needs WebGL 2. It has been played in Chrome on a Mac and at
phone size in Chrome's emulator; it has not been tried on a physical phone yet.

## Controls
| | Keyboard and mouse | Touch |
|---|---|---|
| Move, look | W A S D, mouse | left thumb, right thumb |
| Run, jump | Shift, Space | Run, Jump |
| Talk or use | E | Use |
| Drive, horn | F, H | Drive, Horn |
| Phone: story, map, people, journal | Tab | Phone |
| Hint, photograph, kick | G, P, Q | tap the goal; Photo in the phone |

The game works offline once loaded, has no accounts, makes no network requests of its own and collects nothing. Saves stay on your device.

## Working on it
Needs [Godot 4.8](https://godotengine.org): `godot --path game`. Start with `docs/status.md`, then `docs/design/architecture.md`. Sources for every
fact in the game are in `docs/research/mumbai-lives/sources.md`; third-party art and fonts are listed in `docs/PROVENANCE.md`.

All people, shops, schools and teams are fictional.

## The earlier version
The first Mumbai Unlocked, a three.js game, is kept in `archive/browser-version/` and still
[runs here](https://glowstonesq1.github.io/City-of-Data/archive/).
