# Mumbai Unlocked — Visual Reference Pack

This pack contains two user-supplied visual references for the Mumbai Unlocked game project.

## Files

### 01-current-build-character-customizer.webp
The current game's character selection/customization screen and its present 3D scene.

Use this to understand the current implementation and identify what should be preserved or improved:
- Existing character selection and customization controls.
- Existing player character and 3D scene.
- Current lighting, proportions, geometry and environment quality.

Do not assume the scene shown here is the desired final look.

### 02-third-person-urban-open-world-inspiration.webp
The user's target visual inspiration for the in-game camera and environment.

Use as visual direction for:
- Third-person, over-the-shoulder camera framing.
- Character scale and placement in the foreground.
- Dense, layered urban streets.
- Tall, varied buildings and detailed facades.
- Street-level depth, signage, lighting and atmospheric perspective.
- Traffic, pedestrians and environmental activity.
- A compact, readable game HUD/minimap.

This is an inspiration reference only. Do not reproduce the source game's exact characters, assets, map, UI, branding, logos or protected designs. Translate the broad visual qualities into an original Mumbai setting.

## Important product direction

The intended product is a genuine playable 3D open-world game, not a dashboard, quiz site or sequence of educational forms.

The world should be designed for multiple device classes:
- Desktop/laptop with keyboard and mouse.
- Touch-first phones.
- Tablets.
- Different screen aspect ratios, resolutions and performance levels.

Responsive design means adapting the gameplay camera, controls, HUD, UI and rendering quality to each device — not merely shrinking the desktop UI.

## Suggested use in Claude Code

Attach both images to the active Claude Code conversation, or place this folder's files in the repository at:

docs/references/

Then ask Claude to inspect the current project, compare it to these references, and propose/implement a staged improvement without deleting working systems or replacing the existing engine without a strong technical reason.

The second image is a visual target, not an instruction to clone another game. Preserve an original Mumbai identity.
