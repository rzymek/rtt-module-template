# <GAME NAME> — Rally the Troops module

<!--
How to use this template: `pnpm rename:local <id> "<GAME NAME>" <bgg id>` copies it to spec.md; fill in every <…>
left there and delete what doesn't apply (e.g. the area map notes for a hex game). Lines starting with "> " are
optional notes to keep or drop. For a machine other than the template author's, use spec-template.md (pnpm rename).
-->

## Game

- Name: <GAME NAME> (bgg: <id>), module id: <id> (lowercase, dashes: the server's title_id)
- Type: <block game | hex & counter | area movement | point-to-point>
- Resources in @resources/: rules PDF, map image, counter images, etc.
- Closest existing modules to learn from:
  - ours (TypeScript, same structure): @../bobby-lee (blocks, hex; the most polished), @../triomphe-a-marengo (areas drawn as
    SVG), @../band-of-brothers (hex & counter, scenarios, LOS), @../googe-green (series rules + game data)
  - official (@../../official-modules/, plain JS, different structure: for rules ideas only): <e.g. verdun (areas +
    blocks), rommel-in-the-desert, hammer-of-the-scots (Columbia blocks)>

## Starting point

This project is a copy of @../module-template (a runnable placeholder game; see its README.md), renamed with
`pnpm rename:local <id> "<GAME NAME>" <bgg id>`. In the first commit:

- delete the placeholder game: `src/rules/game/*` (but keep `map.ts` and `map-data.ts` as the pattern), the
  placeholder states and their specs, the placeholder parts of `src/play/*`, `cover.png`;
- delete the map pipeline this game doesn't use (`tools/map/hex` or `tools/map/area`, and its spec), and make
  `pnpm gen:map` run the one kept (the template has `gen:map` for hexes and `gen:map:area` for areas);
- keep the generic scaffolding: configs, globals, lifecycle, the specs for names/playouts/map, the tools.

## Environment

- RTT server sources: /home/rzymek/devel/rtt/server, running at http://localhost:8080/.
- Node (bash): `PATH=/home/rzymek/.local/share/nvm/v24.15.0/bin:$PATH`.
- Deploy: `RTT_DIR=/home/rzymek/devel/rtt/server pnpm run build` — bundles, then runs tsc, lint and the tests,
  including the random playouts against the new build. The server picks it up at once.
- First deploy only: `sqlite3 db < public/<id>/title.sql` in the server dir, then `touch server.js` there: the server
  reads the titles when it starts.
- Commit locally; never push unless I ask: a push to master can deploy to the live site.
- Checks one by one: `pnpm build:tsc`, `pnpm build:lint`, `CI=1 pnpm vitest run`.
- Fuzz: from the server dir, `timeout 180 env MAX_TIMEOUT=20000 bin/rtt-fuzz <id>`, then grep
  `fuzzer/log-<id>.txt` for errors (the default 250 ms timeout gives false failures; it runs forever).
- Shared code: `@rzymek/rally-the-troops-module` (/home/rzymek/devel/rtt/rally-the-troops-module). Use what it has
  (see its README) instead of writing your own, but keep it to the bare minimum: small generic utility functions that
  any module would use unchanged. Everything else lives in this module, even when another module has something similar:
  editors, map tools, drawing, UI, anything that gets adjusted per game. Don't change the package while working on
  the plan; list what would fit it in NOTES.md under "Library candidates".
- Docs (spec, PLAN.md, NOTES.md) are local Markdown files in the repo.

## How the work goes

There is **one planned stop**: after step 0, for me to check the resources, the map and the plan. Once I approve,
carry out the whole plan without stopping, one commit per step, and stop at the end, before the polish pass.

## Step 0 — resources, map and plan (no game rules in code yet)

1. Extract the rules to `resources/rules.txt` (`pdftotext -layout`) and commit it, so later sessions can grep it.
   Generate the rules page: `pnpm exec rtt-rulebook resources/rules.pdf --title "<GAME NAME> - Rules"`.
2. Check that the resources are complete: go through the rules and list every component they mention (map, counters or
   blocks with both sides, cards, charts and tables, player aids, scenario set-ups, errata), and compare it with what
   is in `resources/`, counts included. Report what is missing, unreadable or contradictory; I may have the physical
   game and can scan it.
3. If there is a VASSAL module (`.vmod`) in `resources/`, take what you can from it before measuring or drawing
   anything. `pnpm exec rtt-vassal resources/<game>.vmod` lists its boards, hex grids, zones and set-ups; `--pieces`
   the pieces with their images, `--save "<set-up>"` where each piece of a set-up is (`--json` for the details). For
   scripts, `/vassal` in the library gives the same as data. Don't decode the files yourself. The images (map,
   counters, cards, charts) come out with `unzip`, outside the repository. The library's README lists what it can't
   read. Where the VASSAL module disagrees with the printed game, the printed game wins: note it.
4. Map: scrub the template (see Starting point), then get as far as you can by yourself:
   - Hex map: put the grid into `tools/map/hex/grid.ts`, from the VASSAL module or measured. Make borderline partial
     hexes at the map's edges playable, and list them for me.
   - Area / point-to-point map: **don't extract areas from the image.** The source is `resources/map-areas.svg` (one
     closed straight-line path per area, shared borders snapped; ids matching the printed names, labels as the names
     to show); `pnpm gen:map` generates the map data from it. If the VASSAL module has the areas
     as zones, make it with `pnpm exec rtt-vassal resources/<game>.vmod --areas "<board>"` and check it; otherwise ask
     me to draw it, as soon as you know it's needed.
   - Add a layer to `tools/map/layers.ts` for everything the rules need to know about the map, and detect what you can
     from the image with a tool. It fills only empty layers, and replaces marked ones only when run with
     `--overwrite`: never overwrite my corrections.
   - Find the tracks, boxes and holding areas printed on the board, and measure where their boxes are: markers go
     there (see UI requirements). Extend the editor to show them, so that I can check and correct them too.
   - For the map check, start `pnpm edit:terrain` and give me the link, with a list of what was detected, what you are
     unsure of and what couldn't be detected. I correct it there.
5. Write `PLAN.md` (format below): the rule sections grouped into small implementation steps, in order (set-up +
   basic movement first, victory and scenarios last), each with a one-line "how to verify in the UI".
6. List every rules question you can find (ambiguities, component counts that don't match, missing data) as
   multiple-choice questions, each with your recommendation. Look hard: this is the time to ask, as you won't stop
   for them later.
7. Commit, then **stop**: resources, map check, questions and plan in one message. Wait until I approve. If I send
   something new (a scan, the areas SVG), process it and finish the checks it affects first.

## Implementation loop — after my approval, without stopping

For each step in PLAN.md:

1. Implement the rules of that step only. Prefer data (tables in `src/rules/game/*-data.ts`, terrain layers) over
   code branches.
2. Add vitest specs for the rule logic (legal moves, edge cases, the questions I answered).
3. Run the checks and the fuzzer; fix everything they find. The fuzzer plays without options: `playout.spec.ts` plays
   random games of every scenario with the options of create.html.
4. When the step changes what the players see, look at it in a browser with `pnpm harness` (see Tools): set the
   position up, take a screenshot, click through it, check the console for errors.
5. Update `PLAN.md` (status) and `NOTES.md` (see below).
6. Deploy, commit locally (one commit per step, message names the rule numbers).
7. Go straight on to the next step. Don't stop to report, to have a step verified, or to ask whether to continue.

I may edit the code while you work: run `git status` before each step and each commit, never overwrite or revert my
changes, and keep them out of your step's commit.

When the rules are unclear mid-step, don't stop: pick the most literal reading, mark it `ASSUMED` in NOTES.md with the
alternatives, keep it easy to change, and carry on. When something is missing, use a clearly marked stand-in, note it,
and carry on. Stop early only when nothing left in the plan can be done without me.

When all rules, scenarios and variants are done, audit them: read `resources/rules.txt` again from the start, section
by section, against the code, not against PLAN.md; fix what is wrong or missing, each with a spec. Then **stop before
the polish pass** and report:

- a checklist to verify the game by: what to click, what should happen, step by step;
- every `ASSUMED` reading, as a multiple-choice question with your recommendation;
- stand-ins and what is not implemented;
- the polish you propose. Do it once I've answered.

## PLAN.md (in the repo, committed)

A status legend (`[ ]` todo, `[~]` in progress, `[x]` done), the scope (what is left out and why), then one table:

| # | Step | Rules | How to verify in the UI |
|---|------|-------|-------------------------|
| 1 | [x] **Scrub the template** — … | — | Create a game: an empty map, no errors in the console. |
| 2 | [ ] **Map** — … | 2.0 | Terrain overlay matches the printed map. |
| 3 | [ ] … | … | … |

## NOTES.md (in the repo, committed)

- Decisions: what I confirmed, with the date.
- Readings of the rules: every interpretation I confirmed or you assumed (`ASSUMED`), with the rule number.
- RTT deltas from the printed rules: where the module has to differ (e.g. soft-locks, simultaneous play turned into
  turns), and why.
- Map/component data: where it comes from, how to regenerate or correct it.
- Undo: when undo is cleared (dice, hidden information revealed, hand-off to the other player).
- Library candidates: small generic utilities that could move to `@rzymek/rally-the-troops-module`.
- Not implemented, and stand-ins for missing resources: and why.

Keep session-only state (current step, how to resume) in Claude memory too, so "continue" in a fresh session picks
up at the right step.

## Conventions (as in the template)

- States: `StateDefinition` objects in `src/rules/procedures/`, all registered in `src/rules/index.ts`.
  Sub-procedures with `call(name, env)` / `end(result)`, the caller's `_resume` reading `L.$`. What a state needs
  only while it runs lives in its `L` (typed with a `scope()` helper), not in `G`. The first state is entered with
  `call` (in on_setup), then `goto`.
- Top-level names must not clash with framework.js (`log`, `action`, `finish`, `resume`, …): `names.spec.ts` checks.
- The rules and the client share types only. Constants or code both bundles import at runtime break rules.js:
  give the client its own copy (or generate it).
- `G`, `L`, `R`, `V`, `P` and `ROLES` are declared in `globals.ts` only (`names.spec.ts` checks). If the roles depend on
  the scenario, `playout.spec.ts` checks them on the built rules.js: the bundler can break what works in the sources.
- Options: checkboxes in `create.html`, read with `normalizeOptions()` in on_setup.
- Hidden information: `on_view` sends each role only what it may see (with an `on_view.spec.ts`); reveal things only
  after the undo stack is cleared.
- Dice: only `rollDie()` from the library (it clears undo first), and only in a Roll state whose button names what
  it is for (`rollButton(label)`), after a log line giving the context (what for, modifiers, what is needed).
- Log: `.h1` / `.h2` headings; pieces and places written with `ref(kind, id, name)` from the library, rendered by
  `createLogRenderer` on the client; extra classes (`.hit`, `.loss`, …) for colour. Both players read the same log:
  what one of them may not know is named neutrally, without a `ref` ("a concealed unit").
- Clicks: verb lists in `src/play/actions.ts`, resolved with `actionFor()`; legal targets get `legal-<verb>` classes.
- Client hooks are assigned bare: `on_init`, `on_update`, `on_log`, and the optional `on_prompt` (returns HTML: use
  `escapeHtml()`), `on_reply`, `on_init_log` and `on_pie`. Don't use `on_static_view` in the rules: it fails in the
  server's framework.js. Never change or copy framework.js.
- Tests: `stubFramework()`, the `vi.mock("../globals", …)` pattern, `offered()`, `gotoRecorder()`, dice as a queue
  (see the template's specs; `shuffle` is the real one and draws from the same `random`); `playout.spec.ts` plays
  random games against the build.
- Lint: no warnings left (`pnpm build:lint`).

## UI requirements (from the first step, not as a late polish)

- Undo: every action undoable until randomness or hidden information is revealed.
- Dice: every roll is triggered by a player with its Roll button, routine ones (weather, initiative, …) and the
  defender's included; never roll in the background (see Conventions). No roll comes as a surprise, and the player can
  still undo before it, as the roll itself can't be undone.
- No needless clicks: skip steps with nothing to do and make forced choices for the player, saying so in the log. This
  never applies to rolls.
- An action that reveals something or hands over to the opponent, and so can't be undone, first waits for a
  confirmation (Done), with Undo still available. A Roll or End turn button is its own.
- The map is always centered: at any zoom and after a resize while it fits the window, and when it is wider it opens
  at its middle. The template does this (`#mapwrap` in play.css, play.ts): keep it when changing the page's layout.
- The board shows the state of the game, as on the table. Whatever has a printed place goes there as a marker: turn,
  phase, weather, VP, morale, supply and other point tracks, holding and eliminated boxes, control and status markers
  on spaces and pieces. Where a track's boxes are is map data, generated with the map, not pixel offsets in the
  client's code. Markers that share a box stay readable; where a marker or box is something to act on, clicking it
  acts.
- The side panel stays simple: the roles, the log, and in `#turn_info` one or two lines at most, only for what has no
  place on the board. Never repeat there what the board already shows. Pools, off-map pieces and trays that the
  board has no room for go beside the map, not in the side panel.
- Selection: clicking a piece highlights its legal destinations/targets; clicking a highlighted space or piece acts.
  Other actions as buttons with the rule's name.
- Explain the rules as they apply. The player should never have to wonder why something can't be done:
  - the prompt says why an expected option is unavailable, with the rule number: "cannot advance: in an enemy ZOC
    (6.2)", not just "cannot advance"; likewise when a step is skipped, forced, or ends by itself (in the log);
  - tooltips say why a particular piece or space isn't available ("already moved", "stacking limit: 2 (5.1)") and what
    goes into a number (movement cost, odds, each die roll modifier);
  - the prompt tips off consequences that are easy to miss before the player commits ("entering ends its move").

  The reasons come from the same functions that decide what is legal (as `whyNoMove` does in the placeholder game), so
  that they can't disagree; test them. The rules send them in the view, and never one that gives away hidden
  information.
- Log: entries separated and color-coded by action type; piece and place names highlight on hover and pan to on
  click (including pieces revealed later, but never giving away hidden ones).
- Menu: "Rules" (the rulebook page, new tab; also linked from about.html), "Terrain overlay" showing what the rules
  know about the map (spaces, adjacency, roads, terrain, objectives, tracks) to check against the printed map; a
  toolbar button to hide the pieces.
- Pieces: drawn to match <the look of the game image / counter sheets>; stacks and crowded areas stay readable.

## Tools

- TypeScript only (no Python) for tools: map import, data generation, editors.
- `pnpm harness` — the built module in the real client, without a server or an account (`RTT_DIR` as for the build;
  build first): http://localhost:8766/?steps=50&option=<name>&role=<role>&do=<verb>:<argument>,… plays random and then
  given actions first (see `tools/harness.ts`, also for a headless screenshot). `harness.state` is the game state.
- `pnpm gen:map` — regenerate the map data and map.svg from the sources; `map.spec.ts` fails when they are stale.
- `pnpm edit:terrain` — the terrain editor (http://localhost:8765) over the map: every terrain layer of
  `tools/map/layers.ts` (spaces, borders/hexsides, named places, set-up and entry areas, …) can be marked there.
  What can be detected from the image is detected by a tool, but every kind of feature must be reviewable and
  correctable in the editor; never type terrain into the game's code by hand. The editor is this module's own code
  (`tools/terrain-editor/`): extend it when the map needs something it can't mark or show (roads as links, directed
  hexsides, track boxes, …).

## Ask me for (at the stop after step 0)

- Missing resources: scans, counts, errata.
- The areas SVG (area maps), or corrections to it.
- Terrain marking with the editor.
- Any rule reading that changes how the game plays (one found later is `ASSUMED`, and asked about at the end).
