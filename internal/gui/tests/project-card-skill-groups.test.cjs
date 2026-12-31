// Run with Node's test runner and Playwright on the module path; see README.md.
  // A project's own skills list is grouped by source as the Library's list is:
// a heading for each repository the project's skills come from and this
// computer's, a big group again by the folder its skills sit in, with each
// heading's count, its agents' chips and its fold — its own, not the
// Library's list's, which has the same groups. One group alone has its
// heading too, and its All and chips stand in the Library list's column, All
// as quiet as there (hidden at rest on a skill row, dim on a heading).
// In every language at phone width, on Chromium and WebKit. No backend: the
// API is faked.
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { test } = require("node:test");
const { chromium, webkit } = require("playwright");

const assets = path.resolve(__dirname, "../assets");
const HOME = "/Users/emo";
const APP = HOME + "/code/app";
const SOLO = HOME + "/code/solo";
const agent = (id, name, more = {}) => ({ id, name, icon: "", skills: `${HOME}/.${id}/skills`, ...more });
const gh = (name, folder, repo = "acme/kit") => ({
  name, description: name + " things", agents: [], kind: "github",
  source: `https://github.com/${repo}/tree/main/${folder}/${name}`,
});
const local = (name) => ({ name, description: name + " things", agents: [], kind: "folder", source: `${HOME}/.agents/skills/${name}` });

const KIT_SKILLS = ["esw-one", "esw-two", "esw-three", "hls-one", "hls-two", "vivado-one", "vivado-two", "vivado-three", "vivado-four"];
const SKILLS = [
  gh("esw-one", "esw"), gh("esw-two", "esw"), gh("esw-three", "esw"),
  gh("hls-one", "hls"), gh("hls-two", "hls"),
  gh("vivado-one", "vivado"), gh("vivado-two", "vivado"), gh("vivado-three", "vivado"), gh("vivado-four", "vivado"),
  gh("tool-one", "tools", "other/tool"),
  local("local-one"),
];
const INITIAL = {
  "esw-one": ["claude"], "esw-two": ["codex"], "esw-three": ["claude", "codex"],
  "hls-one": ["claude"], "hls-two": ["codex"],
  "vivado-one": ["claude"], "vivado-two": ["claude"], "vivado-three": ["codex"], "vivado-four": ["claude"],
  "tool-one": ["claude"],
  "local-one": ["codex"],
};

function server(lang, posts) {
  const projectSkills = { [APP]: { ...INITIAL }, [SOLO]: Object.fromEntries(KIT_SKILLS.map((n) => [n, ["claude"]])) };
  const lib = () => ({
    dir: `${HOME}/.magpie/library`, backups: `${HOME}/.magpie/backups`, home: HOME,
    agents: [
      agent("claude", "Claude Code", { projectSkills: ".claude/skills" }),
      agent("codex", "Codex", { projectSkills: ".agents/skills" }),
      agent("alma", "Alma"),
    ],
    instructions: { agents: [] }, servers: [], skills: SKILLS, foundServers: [], foundSkills: [],
    projects: [
      { dir: APP, name: "app", copy: false, skills: { ...projectSkills[APP] }, placed: [], servers: {}, wrote: {} },
      { dir: SOLO, name: "solo", copy: false, skills: { ...projectSkills[SOLO] }, placed: [], servers: {}, wrote: {} },
    ],
  });
  return async (route) => {
    const req = route.request(), url = new URL(req.url());
    if (url.pathname === "/boot.js") return route.fulfill({ contentType: "text/javascript", body: `window.bootPrefs = {lang:"${lang}",theme:"light",web:true};` });
    if (url.pathname === "/wails/runtime.js") return route.fulfill({ contentType: "text/javascript", body: "export const Window = {};" });
    if (url.pathname === "/api/state") return route.fulfill({ json: { agents: [], profiles: [], settings: { lang, theme: "light" } } });
    if (url.pathname === "/api/library") return route.fulfill({ json: lib() });
    if (url.pathname === "/api/library/projects/skills") {
      const b = req.postDataJSON();
      posts.push(b);
      for (const n of b.names) {
        if (b.agents.length) projectSkills[b.dir][n] = b.agents;
        else delete projectSkills[b.dir][n];
      }
      return route.fulfill({ json: { ...lib(), result: { changed: [], problems: [] } } });
    }
    if (url.pathname === "/api/plugins") return route.fulfill({ json: { plugins: [] } });
    if (url.pathname === "/api/usage/quotas") return route.fulfill({ json: [] });
    if (url.pathname === "/api/groups") return route.fulfill({ json: { groups: [] } });
    if (url.pathname === "/api/providers") return route.fulfill({ json: { providers: [], gateway: { running: true } } });
    if (url.pathname.startsWith("/api/")) return route.fulfill({ json: {} });
    const file = path.join(assets, url.pathname === "/" ? "index.html" : url.pathname);
    const contentType = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" }[path.extname(file)];
    await route.fulfill({ body: await fs.readFile(file), contentType });
  };
}

const here = { en: "On this computer", zh: "本机", "zh-TW": "本機", ja: "このコンピュータ", de: "Auf diesem Computer", ko: "이 컴퓨터" };

for (const engine of (process.env.BROWSER ? [process.env.BROWSER] : ["chromium", "webkit"])) {
  test(engine + ": a project's skills are grouped by source as the Library's are", async (t) => {
    assert(["chromium", "webkit"].includes(engine), "BROWSER must be chromium or webkit");
    const browser = await (engine === "webkit" ? webkit.launch() : chromium.launch({ channel: "chromium" }));
    const errors = [];
    t.after(async () => { if (errors.length) console.log(errors); await browser.close(); });
    for (const lang of Object.keys(here)) {
      await t.test(lang, async () => {
        const posts = [];
        const ctx = await browser.newContext({ viewport: { width: 420, height: 1800 } });
        await ctx.addInitScript(() => { try { localStorage.setItem("magpie.libTab", "skills"); localStorage.setItem("magpie.skillPart", "library"); } catch {} });
        const page = await ctx.newPage();
        page.setDefaultTimeout(5000);
        page.setDefaultNavigationTimeout(60000);
        page.on("pageerror", (e) => errors.push(e.message));
        await page.route("**/*", server(lang, posts));
        await page.goto("http://magpie.test/");
        await page.locator('button[data-view="library"]').click();

        // the Library's own groups first: the project's should name and split
        // the same sources
        await page.locator("#view-library .lib-group .lib-grouphead").first().waitFor();
        const libGroups = await page.locator("#view-library .lib-group .lib-grouphead .who .name").allTextContents();
        const libParts = await page.locator('#view-library .lib-group[data-group="gh:acme/kit"] .lib-subhead .name').allTextContents();
        assert.deepEqual(libGroups, ["acme/kit", "other/tool", here[lang]]);

        const card = page.locator("#view-library .lib-project").filter({ hasText: "~/code/app" });
        await card.locator(".lib-projhead").click();
        await card.locator(".lib-projskill").first().waitFor();
        assert.equal(await card.locator(".lib-projgrouphead").count(), 3, "a heading for each source");
        const names = async (loc) => loc.evaluateAll((ns) => ns.map((n) => n.textContent.trim()));
        assert.deepEqual(await names(card.locator(".lib-projgrouphead .who .name")), libGroups, "headings match the Library's groups");
        assert.deepEqual(await names(card.locator(".lib-projparthead .name")), libParts, "a big repository is split as the Library splits it");
        assert.deepEqual(libParts, ["esw", "hls", "vivado"]);
        const kit = card.locator(".lib-projgrouphead").filter({ hasText: "acme/kit" });
        assert.match(await kit.locator(".sub").textContent(), /\b9\b/);
        assert.deepEqual(await names(card.locator(".lib-projparthead .sub")), ["3", "2", "4"]);
        assert.equal(await card.locator(".lib-projskill").count(), 11, "every skill of the project is listed");
        assert.match(await card.locator(".lib-projagents-label").textContent(), /\b11\b/);
        assert.ok(await page.evaluate(() => document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth), "the page doesn't scroll sideways");

        // a group's heading folds and opens its skills, apart from the
        // Library's own group of the same source
        const libKit = page.locator('#view-library .lib-group[data-group="gh:acme/kit"]');
        await kit.locator(".who .name").click();
        await page.waitForFunction(() => document.querySelectorAll("#view-library .lib-project .lib-projskill").length === 2);
        assert.equal(await kit.locator(".lib-projparthead").count(), 0, "a folded group hides its parts");
        assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem("magpie.libProjectFolds")))[APP + "\ngh:acme/kit"], true, "the project card keeps its fold of the group");
        assert.equal(await page.evaluate(() => localStorage.getItem("magpie.libSkillFolds")), null, "the Library's list has no fold of it");
        assert.equal(await libKit.locator(".lib-subhead").count(), 3, "the Library's group stays open");
        await card.locator(".lib-projgrouphead").filter({ hasText: "acme/kit" }).locator(".who .name").click();
        await page.waitForFunction(() => document.querySelectorAll("#view-library .lib-project .lib-projskill").length === 11);

        // a part's heading folds its own skills
        const hls = card.locator(".lib-projparthead").filter({ hasText: "hls" });
        await hls.locator(".name").click();
        await page.waitForFunction(() => document.querySelectorAll("#view-library .lib-project .lib-projskill").length === 9);
        assert.equal(await page.evaluate(() => localStorage.getItem("magpie.libSkillFolds")), null, "nor a part's");
        assert.equal(await libKit.locator(".lib-subhead").count(), 3, "the Library's part stays open");
        await card.locator(".lib-projparthead").filter({ hasText: "hls" }).locator(".name").click();
        await page.waitForFunction(() => document.querySelectorAll("#view-library .lib-project .lib-projskill").length === 11);

        // and folding it in the Library leaves the project card's list alone
        await libKit.locator(":scope > .lib-grouphead > .chev").click();
        await page.waitForFunction(() => document.querySelectorAll('#view-library .lib-group[data-group="gh:acme/kit"] .lib-subhead').length === 0);
        assert.equal(await card.locator(".lib-projskill").count(), 11, "the project card's group stays open");
        await libKit.locator(":scope > .lib-grouphead > .chev").click();
        await page.waitForFunction(() => document.querySelectorAll('#view-library .lib-group[data-group="gh:acme/kit"] .lib-subhead').length === 3);

        // a group heading's chips turn the whole group on for an agent at once
        posts.length = 0;
        await card.locator(".lib-projgrouphead").filter({ hasText: "acme/kit" }).locator('.lib-ag[data-agent="codex"]').press("Enter");
        await page.waitForFunction(() => [...document.querySelectorAll("#view-library .lib-project .lib-projgrouphead")]
          .some((h) => h.textContent.includes("acme/kit") && h.querySelector('.lib-ag[data-agent="codex"]')?.classList.contains("on")));
        const added = posts.flatMap((p) => p.names);
        assert.deepEqual([...new Set(added)].sort(), ["esw-one", "hls-one", "vivado-four", "vivado-one", "vivado-two"], "the whole group's missing skills go in for Codex");
        assert.ok(posts.every((p) => p.dir === APP && p.agents.includes("codex") && p.names.every((n) => KIT_SKILLS.includes(n))), "only the group's skills are written");

        // a project whose skills come from one source shows that source's
        // heading over its parts, as the Library's list does when it has one
        // group; its All and chips stand in the Library list's column
        const solo = page.locator("#view-library .lib-project").filter({ hasText: "~/code/solo" });
        await solo.locator(".lib-projhead").click();
        await solo.locator(".lib-projskill").first().waitFor();
        assert.equal(await solo.locator(".lib-projgrouphead").count(), 1, "one group alone has its heading");
        assert.deepEqual(await names(solo.locator(".lib-projgrouphead .who .name")), ["acme/kit"]);
        assert.match(await solo.locator(".lib-projgrouphead .sub").textContent(), /\b9\b/);
        assert.deepEqual(await names(solo.locator(".lib-projparthead .name")), ["esw", "hls", "vivado"], "its parts sit under it");
        assert.equal(await solo.locator(".lib-projskill").count(), 9);
        await page.mouse.move(5, 5);
        const hand = await page.evaluate(() => {
          const solo = [...document.querySelectorAll("#view-library .lib-project")].find((c) => c.textContent.includes("~/code/solo"));
          const box = (row) => {
            const a = row?.querySelector(":scope > .lib-agents");
            const all = a?.querySelector(":scope > .lib-ag.all");
            if (!a || !all) return null;
            const r = a.getBoundingClientRect(), b = all.getBoundingClientRect();
            return { x: Math.round(r.left), all: Math.round(b.left), op: parseFloat(getComputedStyle(all).opacity) };
          };
          return {
            libHead: box(document.querySelector("#view-library .lib-group > .lib-grouphead")),
            libRow: box(document.querySelector("#view-library .lib-group .lib-vl > .row.lib-skill")),
            projHead: box(solo.querySelector(".lib-projgrouphead")),
            projPart: box(solo.querySelector(".lib-projparthead")),
            projRow: box(solo.querySelector(".lib-projskill")),
            projAll: box(solo.querySelector(".lib-projagents")),
          };
        });
        for (const k of ["libHead", "libRow", "projHead", "projPart", "projRow", "projAll"]) assert.ok(hand[k], `no hand on ${k}`);
        for (const k of ["libRow", "projPart", "projRow", "projAll"]) {
          assert.equal(hand[k].all, hand.libHead.all, `${k}'s All is in the Library heading's column`);
          assert.equal(hand[k].x, hand.libHead.x, `${k}'s chips end in the Library heading's column`);
        }
        assert.equal(hand.libRow.x, hand.libHead.x);
        assert.equal(hand.projHead.x, hand.libHead.x);
        assert.equal(hand.projHead.all, hand.libHead.all);
        assert.equal(hand.libRow.op, 0, "a Library skill row's All is hidden at rest");
        assert.equal(hand.projRow.op, 0, "a project skill row's All is hidden at rest too");
        assert.equal(hand.libHead.op, 0.72, "a Library heading's All is dim at rest");
        assert.equal(hand.projHead.op, 0.72, "and a project heading's too");
        // the pick (⋯) stands in one column down the group's and parts' headings
        const picks = await page.evaluate(() => {
          const solo = [...document.querySelectorAll("#view-library .lib-project")].find((c) => c.textContent.includes("~/code/solo"));
          return [...solo.querySelectorAll(".lib-projgroupick")].map((b) => Math.round(b.getBoundingClientRect().left));
        });
        assert.ok(picks.length >= 2, "a pick on the group heading and each part's");
        assert.ok(picks.every((x) => x === picks[0]), `picks are not in one column: ${picks.join(", ")}`);
        // Every installed agent shows as the Library's list shows it; one
        // reading no project skills folder is there, blocked with why
        const alma = solo.locator('.lib-projgrouphead .lib-ag[data-agent="alma"]');
        assert.ok(await alma.count(), "an agent the Library's list shows is on the project card too");
        assert.ok(await alma.evaluate((b) => b.classList.contains("blocked") && b.getAttribute("aria-disabled") === "true"));
        assert.ok((await alma.getAttribute("title")).length > 0, "the blocked chip says why");
        // Trash on a project skill takes it out of this project only
        assert.equal(await card.locator(".lib-projskill .lib-projrm").count(), 11, "each project skill has its trash");
        assert.ok(await card.locator(".lib-projgrouphead .lib-projrm").count(), "the group heading has one");
        assert.ok(await card.locator(".lib-projparthead .lib-projrm").count(), "each part heading has one");
        const row = card.locator(".lib-projskill").filter({ hasText: "tool-one" });
        await row.hover();
        await row.locator(".lib-projrm").click();
        await page.waitForFunction((dir) => document.querySelectorAll(`#view-library .lib-project[data-dir="${dir}"] .lib-projskill`).length === 10, APP);
        assert.deepEqual(posts.at(-1), { dir: APP, names: ["tool-one"], agents: [] }, "only this project's placement is cleared");
        assert.ok(await page.locator("#view-library .lib-group .lib-skill").filter({ hasText: "tool-one" }).count(), "the Library keeps the skill");
        const part = card.locator(".lib-projparthead").filter({ hasText: "hls" });
        await part.hover();
        await part.locator(".lib-projrm").click();
        await page.waitForFunction((dir) => document.querySelectorAll(`#view-library .lib-project[data-dir="${dir}"] .lib-projskill`).length === 8, APP);
        assert.deepEqual([...posts.at(-1).names].sort(), ["hls-one", "hls-two"], "a part's trash clears the part's skills");
        assert.deepEqual(posts.at(-1).agents, [], "nothing in the Library is touched");
        assert.ok(await page.locator("#view-library .lib-group .lib-skill").filter({ hasText: "hls-one" }).count(), "still in the Library");
        // its fold is its own, not the Library's
        await solo.locator(".lib-projgrouphead").locator(".who .name").click();
        await page.waitForFunction((dir) => document.querySelectorAll(`#view-library .lib-project[data-dir="${dir}"] .lib-projskill`).length === 0, SOLO);
        assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem("magpie.libProjectFolds")))[SOLO + "\ngh:acme/kit"], true);
        await solo.locator(".lib-projgrouphead").locator(".who .name").click();
        await page.waitForFunction((dir) => document.querySelectorAll(`#view-library .lib-project[data-dir="${dir}"] .lib-projskill`).length === 9, SOLO);
        const libFolds = JSON.parse(await page.evaluate(() => localStorage.getItem("magpie.libSkillFolds") || "{}"));
        assert.equal(libFolds["gh:acme/kit"], false, "the Library's own fold of acme/kit is untouched");
        assert.ok(Object.keys(libFolds).every((k) => !k.includes(SOLO)), "no fold of the project card's goes into the Library's list");
        assert.equal(await libKit.locator(".lib-subhead").count(), 3, "the Library's group of the same source stays open");
        assert.deepEqual(errors, []);
        await ctx.close();
        await ctx.close();
      });
    }
  });
}
