import {readdirSync, readFileSync} from "node:fs"
import {expect, it} from "vitest"
import {frameworkNameClashes} from "@rzymek/rally-the-troops-module/testing"

const rulesDir = new URL("./", import.meta.url)

it("declares no top-level name that would replace one of the framework's (e.g. resume, finish)", () => {
  expect(frameworkNameClashes(rulesDir.pathname)).toEqual([])
})

// Another top-level `const G` makes the bundler rename one of the two, and framework.js links to the wrong one.
it("declares the names framework.js links to in globals.ts only", () => {
  const elsewhere = readdirSync(rulesDir, {recursive: true, encoding: "utf8"})
    .filter(file => file.endsWith(".ts") && !file.endsWith(".spec.ts") && file !== "globals.ts")
    .flatMap(file => [...readFileSync(new URL(file, rulesDir), "utf8")
      .matchAll(/^(?:export )?(?:const|let|var|function|class) (G|L|R|V|P|ROLES)\b/gm)].map(it => `${file}: ${it[1]}`))
  expect(elsewhere).toEqual([])
})
