# Critterwave

![Critterwave wordmark with PLAY beneath it](images/og-image.png)

Choose your critter. Dance for foes. Survive **30 waves**.

A tiny browser RPG: pick a critter hero, fight alliterative foes, heal, dance, and beat the campaign.

**Play online:** [https://bunhouselabs.itch.io/critterwave](https://bunhouselabs.itch.io/critterwave)

## Features

- Turn-based combat in the browser · no install
- Win **30 waves** against a random selection from **101** hand-picked alliterative foes (critters and fantasy creatures)
- **Levels 1–10** · classic RPG pacing: stay Lv 1 for waves 1–3, level up at **4, 7, 10…**. HP, ATK, and healing reliability grow with you. XP shows the next level, then a full MAX meter at level 10
- Foe **LV** varies around yours · easier critters fight below your level, tougher ones above (same rules from wave 1)
- Pick any roster emoji as your hero, name them, and choose a **card color** (randomly preselected on first setup) · the setup grid only shows **full rows** (the column count follows your window width)
- **Light and dark themes** · Settings remembers Light, Dark, or Device. The browser and installed app also use the active theme
- **Heal** (1–7 HP at Lv 1, gradually increasing to 8–12 HP at Lv 10) on your turn. It’s the main way to recover HP. The foe counterattacks. It does not build HYPE
- **Dance** for random foe reactions · HYPE for you and/or the foe when the line grants it, or neither (max **5 HYPE** each, with **+1 ATK per HYPE**)
- Taking damage drops **1 HYPE** (yours or theirs when they get hit)
- **Partial heal after each wave victory** · regain **30%** of missing max HP (rounded up). A sparkle and floating number show how much HP you regain. The start of wave 1 and beating all 30 waves still fully top you up
- A fresh shuffled roster each run; defeated or skipped foes never return during that run
- The victory celebration features only the critters defeated in that run, once each, with larger sprites on desktop
- **Records persist** in this browser (personal best, wins, and completed runs)
- Procedural **music and sound effects** with separate High / Low / Off controls
- **Motion and contrast** controls under Settings → Display: On, Off, or Device
- **Combat hints** on early fights · see [Combat hints](#combat-hints) below
- **Mid-run save** · refresh and your fight continues (with a “restored” message)
- Responsive battle screen centered in the available space, with browser safe-area support and single-row LV, ATK, and HYPE stats; short desktop windows scroll instead of clipping
- Shared large, touch-draggable scrollbars in the critter picker, full battle log, and scrollable dialogs
- Settings apply and save immediately when selected
- Retro **CRT scanlines** · subtle in both light and dark mode
- Title screen credits Bunhouse Labs

## Accessibility

- **Theme:** Light, Dark, or Device.
- **Motion:** On, Off, or Device. Steady feedback replaces flashing animations when motion is off.
- **High contrast:** Black-and-white interface in Light or Dark, with On, Off, or Device controls. System forced-colors palettes are respected automatically.
- **Audio:** Adjust or mute music and sound effects independently.
- **Screen readers:** Labeled controls, selection states, HP, HYPE, and XP progress indicators, low-health warnings, paced combat announcements, and an expandable battle log. Rapid actions coalesce into the latest result rather than queueing every turn.
- **Keyboard:** Tab and Shift+Tab navigation, visible focus indicators, arrow-key selection, and focus containment within dialogs.
- **Touch:** Large touch targets and draggable scrollbars.
- **Layout:** Resizable desktop windows with scrolling when needed.
- **Orientation:** Mobile play currently requires portrait orientation.

## Controls

| Action | Notes |
|--------|--------|
| Attack | Foe may counterattack. Counter damage drops 1 HYPE |
| Heal | Random level-scaled HP recovery (**1–7** at Lv 1, rising to **8–12** at Lv 10). Foe counterattacks. It does not build HYPE |
| Dance | Random reactions can grant you or your foe HYPE. Each HYPE grants +1 ATK |
| Run | Permanently skip this foe · same heal roll as **Heal**, same wave, next unused foe, lose all HYPE. Unavailable on wave 30 or when every remaining foe is needed to win |

## Combat hints

Hints teach the four actions during your first run (each dismisses after you use that action once).

| When | What you see |
|------|----------------|
| **Setup** | Subtitle under “Which critter are you?” · *Defeat all 30 waves to win!* |
| **First fight** | **Attack** pulses twice, then keeps a steady **outline** until your first strike (no popup) |
| **Low HP** (~60% or below) | **Heal** outline + tooltip: *Restore HP · foe will hit back.* |
| **After a wasted heal** (or wave 12+ at full HP with 0 hype) | **Dance** outline + tooltip: *Dance may add HYPE · makes hits stronger, for you and/or the foe.* |
| **Lethal HP** (foe’s hit would KO you) | **Run** outline + tooltip: *Run away · skip this foe permanently, heal a little, and lose all HYPE.* |

Highlighted buttons pulse twice, then keep a steady outline (purple in light mode and yellow in dark mode). First-time HP highlights use the same theme accent; tutorial popups retain their gold outline in both themes. With motion off, the outline is steady from the start. Hint state is saved with your run. The HYPE label and bar flash together three times on the first gain and first full meter per side; the third full-meter pulse settles into the steady glow, and subsequent full meters glow without flashing. HYPE pops match the light-mode violet and dark-mode gold highlights. Entering lethal HP range pulses twice, then the health bar retains a steady warning outline until safe.

## Footer

| Element | What it does |
|---------|----------------|
| **Best / Wins** | Highest number of waves cleared until your first win, then the number of runs completed by defeating all 30 waves. |
| **Runs Played** | How many runs you’ve finished (game over or victory). |
| **Settings: Theme** | Light, Dark, or Device switches palette (including foe card accents), `theme-color`, and PWA manifest. The choice persists in this browser. |
| **Settings: Contrast** | On uses a black-and-white interface in the active theme, Off keeps its normal appearance, and Device follows the browser preference. System forced colors are respected in every setting. |
| **Settings: Audio** | Sets music and sound effects independently to High, Low, or Off. The choice persists in this browser. |
| **Mute sound** | Silences both channels immediately, showing Off for both in Settings; unmuting restores their prior levels. |
| **How to Play** | Stats, actions, feedback & questions, more from Bunhouse Labs, and the privacy policy. |
| **New Run** | Opens a confirmation directly for a new hero and fresh run. High score and runs played are kept. Confirm dialog restores if you refresh mid-prompt. |
| **Settings: Clear Data** | Deletes your critter and all saved history on this browser. Confirm dialog restores if you refresh mid-prompt. |

## What gets saved

Version 2.0 shortens the campaign to 30 victories. Active 1.x runs and high scores convert proportionally (for example, wave 55 becomes wave 17 at the same level). The original save and finished-run history are backed up locally, preferences and runs played are retained, and skipped opponents stay skipped. Clear Data removes the backup too.

Stored under `critterwave-v1.1` in the browser (migrates automatically from `critterwave-v1.0`, `critterwave-v0.7`, and `critterwave-v6`):

- **Wins** · completed victories; old saves can recover at least one previously won campaign, since the prior version recorded only the best wave
- **Personal best** · retained to recognize new records on the game-over screen
- **Runs played** · how many runs you’ve finished (game over or full win)
- **Light / dark** · `colorMode` and a separate preference for Light, Dark, or Device
- **Audio levels** · independent music and sound-effect levels, plus a persistent global mute preference
- **Hero** · emoji, name, and card color from your last run
- **Active run** · HP, your hype and foe hype, current foe, wave, turn, combat-hint progress, shuffled foe order, unused opponents, permanently skipped foes, and any open **New Run** / **Clear Data** confirm (until game over or victory)

## Project layout

```
index.html              # assembled entry page (generated · see below)
html/
  index.template.html   # shell + partial placeholders
  partials/             # setup, combat, app chrome, game-over, …
css/
  styles.css            # hub that @imports module CSS files
  *.css                 # tokens, base, setup, presentation, combat, …
assets/theme-boot.js    # applies saved light/dark before first paint (v1.1 save, legacy fallback)
src/
  game.ts               # thin entry · imports game/app init
  game/
    app.ts              # boot, setup, footer, confirm wiring
    app-help.ts         # Help and Settings dialogs
    audio.ts            # procedural music, sound effects, and channel levels
    combat.ts           # turn actions, foe queue advances
    presentation.ts     # main HUD render pass (panels, bars, game-over shell)
    combat-mechanics.ts # pure combat math/helpers used by combat.ts
    combat-gate.ts      # when combat actions are blocked (busy, confirms, end screens)
    foe-queue.ts        # shuffled foe order and permanent skips
    runtime.ts          # shared combat busy / generation guards
    theme.ts            # theme preferences and footer records
    battle-log.ts       # log lines, game-over log history
    teach-popups.ts     # combat hint popups and glow classes
    animations.ts       # combat visuals, damage pops, death/victory
    setup-ui.ts         # hero setup screen and color picker
    hype-ui.ts          # hype meters, teach flashes, dance buffs
    ui-bars.ts          # shared HP/XP bar width helper
    persistence.ts      # snapshots, confirm dialog, page-exit flush
    save-io.ts          # localStorage read/write (no DOM)
    storage-keys.ts     # save key + legacy keys for migration
    colors.ts           # hero/foe card color themes
    hero-setup.ts       # setup name/color helpers
    …                   # constants, data, dom, state, types, stats, foe-queue
  lib/                  # pure rules, combat hints, save validation
  data/                 # foe roster
  content/              # dance lines
  ui/                   # victory celebration
js/                     # compiled output (npm run build · gitignored)
dist/                   # Pages deploy artifact (npm run build:site · gitignored)
scripts/
  build-html.mjs        # html/partials → index.html
  split-css.mjs         # regen css modules from styles.css.bak oracle
  build-site.mjs        # copy deployable files → dist/
  generate-foes.mjs     # regenerate src/data/foes-data.ts
icons/                  # favicons & PWA icons
images/                 # og-image.png (social preview)
tests/                  # Vitest unit tests (mirrors module names)
e2e/                    # Playwright browser tests
.github/workflows/      # deploy + CI
```

## Font credit

[VT323](https://fonts.google.com/specimen/VT323) by the VT323 Project Authors is licensed under the [SIL Open Font License 1.1](fonts/OFL.txt).

## Privacy

[Critterwave Privacy Policy](https://bunhouselabs.com/critterwave/privacy/)

## License

**All rights reserved.** Except as permitted by applicable law or under GitHub’s Terms of Service, no rights are granted to reproduce, modify, distribute, sublicense, or otherwise use Critterwave’s original code, artwork, audio, or documentation without the prior written permission of the rights holder. See [LICENSE](LICENSE).
