// Plays the built module in the real client without the RTT server, an account or a database, to look at it in a
// browser or in a headless screenshot: RTT_DIR=<server checkout> pnpm harness [port], after a build.
//
//   http://localhost:8766/                       a new game, seen by whoever is to act
//   ...?role=Blue                                always seen by Blue
//   ...?scenario=Standard&option=short&seed=7    set-up (option can be repeated)
//   ...?steps=200                                200 random actions first
//   ...?do=select_piece:0,move_space:0101        then these actions, of whoever is to act
//
//   chromium --headless --window-size=1400,900 --virtual-time-budget=5000 --screenshot=out.png "http://localhost:8766/?steps=50"
//
// The page is the built play.html with the server's own client.js; only its WebSocket is replaced, by one that runs
// rules.js in the page. In the console, `harness.state` is the whole game state.
import {existsSync, readFileSync, statSync} from "node:fs"
import {createServer} from "node:http"
import {extname, join, normalize} from "node:path"

const id = (JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {name: string}).name
const publicDir = join(process.env.RTT_DIR ?? "../rally-the-troops", "public")
const port = Number(process.argv[2] ?? 8766)

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2",
}

/** Runs in the page, before client.js. `loadRules` is defined by the script before it. */
function fakeServer(loadRules: () => any) {
  const query = new URLSearchParams(location.search)
  // The client keeps the log of a game it has seen before: every load is a new game here.
  localStorage.clear()
  const rules = loadRules()
  const list = (value: any): string[] => Array.isArray(value) ? value : Object.values(value).flat() as string[]
  const scenario = query.get("scenario") ?? list(rules.scenarios)[0]
  const options = Object.fromEntries(query.getAll("option").map(name => [name, "true"]))
  const roles: string[] = typeof rules.roles === "function" ? rules.roles(scenario, options) : rules.roles
  let seed = Number(query.get("seed") ?? 1)
  const harness = {rules, state: rules.setup(seed, scenario, options)}
  Object.assign(window, {harness})

  const toAct = (): string | undefined => {
    const {active} = harness.state
    const role = Array.isArray(active) ? active[0] : active
    return roles.includes(role) ? role : undefined
  }
  const act = (role: string, verb: string, argument: unknown) => {
    harness.state = rules.action(harness.state, role, verb, argument)
  }
  const choices = (role: string) => Object.entries(rules.view(harness.state, role).actions ?? {})
    .filter(([verb]) => verb !== "undo")
    .flatMap(([verb, value]): [string, unknown][] => Array.isArray(value) ? value.map(it => [verb, it]) : value ? [[verb, undefined]] : [])

  for (let i = Number(query.get("steps") ?? 0); i > 0 && toAct(); i--) {
    const role = toAct()!, offered = choices(role)
    if (offered.length === 0) throw new Error(`no actions for ${role} in ${harness.state.L?.P}`)
    seed = seed * 48271 % 0x7fffffff
    act(role, ...offered[seed % offered.length])
  }
  for (const step of query.get("do")?.split(",") ?? []) {
    const [verb, ...rest] = step.split(":")
    const role = toAct(), wanted = rest.length > 0 ? rest.join(":") : undefined
    const found = role && choices(role).find(([name, argument]) => name === verb && (wanted === undefined || String(argument) === wanted))
    if (!found) throw new Error(`${step} is not offered to ${role} in ${harness.state.L?.P}`)
    act(role, ...found)
  }

  const fixed = query.get("role")
  let role = fixed ?? toAct() ?? roles[0]
  const url = location.href
  const players = () => roles.map(it => ({role: it, name: it}))

  class HarnessSocket {
    readyState = 1
    onopen?: (event: object) => void
    onmessage?: (event: {data: string}) => void
    constructor() {
      setTimeout(() => {
        this.onopen?.({})
        this.tell("players", [role, players(), scenario, options, null])
        this.tell("presence", roles)
        this.update()
      })
    }
    tell(...message: unknown[]) {
      this.onmessage?.({data: JSON.stringify(message)})
    }
    update() {
      this.tell("state", {...rules.view(harness.state, role), log_start: 0}, 0)
    }
    send(data: string) {
      const [command, argument] = JSON.parse(data)
      if (command === "query") return this.tell("reply", [argument[0], rules.query(harness.state, role, argument[0], argument[1])])
      if (command !== "action") return
      try {
        act(role, argument[0], argument[1])
      } catch (error) {
        console.error(error)
        return this.tell("error", String(error))
      }
      const next = toAct()
      if (!fixed && next && next !== role) {
        role = next
        this.tell("pie", [role, players()])
        // The client puts the role in the URL then: a reload would stop following whoever is to act.
        history.replaceState(null, "", url)
      }
      this.update()
    }
    close() {}
  }
  Object.assign(window, {WebSocket: HarnessSocket})
}

const file = (path: string) => join(publicDir, normalize(path))

/** rules.js in a function of its own: its top-level names (log, action, ...) are also the client's. */
const page = () => readFileSync(file(`${id}/play.html`), "utf8").replace(/<head>/, () => `<head>
<script src="/harness-rules.js"></script>
<script>(${fakeServer.toString()})(loadRules)</script>`)
const rulesScript = () => `function loadRules() {
const module = {exports: {}}, exports = module.exports;
(function () {
${readFileSync(file(`${id}/rules.js`), "utf8")}
})()
return module.exports
}`

if (!existsSync(file(`${id}/rules.js`))) throw new Error(`no ${file(`${id}/rules.js`)}: set RTT_DIR and run pnpm run build first`)

createServer((req, res) => {
  const send = (body: string | Buffer, type: string, code = 200) => {
    res.writeHead(code, {"Content-Type": type, "Cache-Control": "no-store"})
    res.end(body)
  }
  const {pathname, search} = new URL(req.url ?? "/", "http://localhost")
  if (pathname === "/") {
    // client.js takes the module's id from the path.
    res.writeHead(302, {Location: `/${id}/play.html${search}`})
    return res.end()
  }
  if (pathname === `/${id}/play.html`) return send(page(), TYPES[".html"])
  if (pathname === "/harness-rules.js") return send(rulesScript(), TYPES[".js"])
  const path = file(decodeURIComponent(pathname))
  if (path.startsWith(normalize(publicDir)) && existsSync(path) && statSync(path).isFile())
    return send(readFileSync(path), TYPES[extname(path)] ?? "application/octet-stream")
  send("not found", "text/plain", 404)
}).listen(port, "127.0.0.1", () => console.log(`${id}: http://localhost:${port}`))
