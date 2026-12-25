import {existsSync, readFileSync} from "node:fs"
import {createRequire} from "node:module"
import path from "node:path"
import {describe, expect, it} from "vitest"
import {playRandomGames} from "@rzymek/rally-the-troops-module/testing"

/** The built rules: `RTT_DIR=<server checkout> pnpm run build` first. Skipped while there are none. */
const rulesPath = path.resolve(process.env.RTT_DIR ?? "../rally-the-troops", "public/module-template/rules.js")
const games = Number(process.env.PLAYOUT_GAMES ?? 20)

type Options = Record<string, string>

interface Rules {
  scenarios: string[] | Record<string, string[]>
  roles: string[] | ((scenario: string, options: Options) => string[])
  setup(seed: number, scenario: string, options: Options): {active: string | string[]}
  view(state: object, role: string): {prompt: string}
}

/** The checkboxes and radio buttons of create.html: the options the server passes to on_setup. */
function createPageOptions(): [name: string, value: string][] {
  const html = readFileSync(new URL("../create.html", import.meta.url), "utf8")
  if (/<select/.test(html)) throw new Error("create.html has a <select>: teach this spec its options")
  return [...html.matchAll(/<input[^>]*>/g)].map(([tag]) => {
    const attribute = (name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1]
    return [attribute("name")!, attribute("value") ?? "on"]
  })
}

/** No options, each one by itself, and all together: the server's fuzzer only plays without any. */
function optionSets(): Options[] {
  const options = createPageOptions()
  const sets = [{}, ...options.map(it => Object.fromEntries([it])), Object.fromEntries(options)]
  return [...new Map(sets.map(it => [JSON.stringify(it), it])).values()]
}

describe.skipIf(!existsSync(rulesPath)).each(optionSets())("the built rules with the options %j", options => {
  const rules = createRequire(import.meta.url)(rulesPath) as Rules
  const scenarios = Object.values(rules.scenarios).flat()

  // On the build, not the sources: the bundler has been seen to change how roles are worked out.
  it.each(scenarios)("%s: starts with one of its roles to act, and every role has a view", scenario => {
    const roles = typeof rules.roles === "function" ? rules.roles(scenario, options) : rules.roles
    const state = rules.setup(1, scenario, options)
    expect(roles).toEqual(expect.arrayContaining([state.active].flat()))
    for (const role of roles) expect(rules.view(state, role).prompt).toBeTruthy()
  })

  /** Random games have to come to an end: no state may leave the active player only actions that go nowhere. */
  it("random games of every scenario end", () => {
    const count = Math.max(scenarios.length, Math.ceil(games / optionSets().length))
    const unfinished = playRandomGames({rulesPath, games: count, maxSteps: 10000, options: () => options})
      .filter(game => game.result === undefined)
      .map(game => `game ${game.game}, ${game.scenario}, after ${game.steps} steps: ${game.state.L?.P}, ${game.state.log[game.state.log.length - 1]}`)
    expect(unfinished).toEqual([])
  }, 600_000)
})
