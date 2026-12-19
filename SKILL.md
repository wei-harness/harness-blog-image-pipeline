---
name: "harness-blog-image-pipeline"
description: "Create on-brand 3.0 isometric blog images (social card 1200x630, blog header 1200x400, blog thumbnail 1280x720) as three options plus a recommendation, from an Asana ticket, a blog URL, pasted text or a Slack request. Works with any capable model (Claude Opus 5.5, Gemini, GPT, etc.) and needs no Figma: the art is a JSON scene rendered to SVG/PNG by a bundled script."
---

# Blog image pipeline (request -> 3 options + recommendation -> Drive -> stakeholder pick -> final)

Every blog image request gets THREE options (different complexity and different background color), each a full set: social card 1200x630, blog header 1200x400, blog thumbnail 1280x720 (16:9). No 1:1 image. We always name a RECOMMENDED option and hand its files over immediately, so devs are never blocked waiting for a stakeholder. If the stakeholder picks a different option, we deliver that one too.

**No Figma, no vendor lock-in.** Art is described as a small JSON scene and rendered by `scripts/render.mjs` (Node 18+, zero dependencies) to SVG and PNG. Any model that can write JSON, run a shell command and look at a PNG can run this skill. See `references/spec.md` for the scene format and `examples/pipeline-failure.json` for a complete three-option spec.

## Capability check (do this first, once per run)
The skill needs only: (1) a shell with `node`; (2) a way to rasterize SVG, which the script finds on its own (`@resvg/resvg-js`, `rsvg-convert`, Chrome/Edge headless, ImageMagick); (3) the ability to view an image file for QA. Optional integrations, used when present and skipped cleanly when not: an Asana tool, a Google Drive tool, Slack, web fetch/search.
- No rasterizer: run `npm i --no-save @resvg/resvg-js` in a scratch directory (or install `librsvg`), or deliver SVGs and say PNGs need conversion.
- Model cannot view images (no vision): still run the script and read its `warnings`, deliver the files, and mark the QA as `not visually checked` in the hand-off. Do not claim visual QA you did not do.
- No Asana/Drive tools: write the comment text and files to the output folder and give them to the user to post/upload. Never invent links.
- Tool names differ by host (e.g. `mcp__Google_Drive__create_file`, an Asana MCP, a Slack connector). Use whatever equivalent the host provides; the steps below name the action, not a specific tool.

## Two phases
**Phase 1: options + recommendation (no waiting).** Read request -> pick idea -> write the spec with Options A/B/C -> render -> QA -> choose the recommendation -> deliver the recommended option's three PNGs (Drive folder, or the output folder if there is no Drive) -> post ONE comment (Asana, or reply in chat) with the three options, our recommendation and reasoning, the files link, and a rule for devs: `Devs: you are not blocked. If there is no response by <date, 2 business days out>, use the recommended option (Option X).` Ask the stakeholder to pick or request changes.
**Phase 2: stakeholder replies.** Picks the recommendation or approves: short confirmation that Option X is final. Picks a different option: deliver that option's PNGs too and post a hand-off comment saying which is final. Wants design changes: edit the spec, render a revision (`option-B-v2`), post it, ask for a quick confirm (default: devs keep the recommendation). Never mark a task complete; never change status, assignee or due date.

## Entry points
- **Asana task/subtask** whose name or notes hold a blog URL, title or doc. Hand off with Asana comments.
- **Direct request in chat** (URL, Google Doc, pasted draft, topic): same two phases in the chat. Show the three options (images or paths to them), say which one we recommend and why, deliver the recommended files. Offer an Asana comment only if a ticket exists.
- **Slack request**: if no ticket exists, create one first (project Visual Design Board gid 1202398139912644, name = blog title or URL, notes = Slack permalink and direction), run Phase 1 on the ticket, reply in the thread with the link.
- **Scheduled run** (daily, unattended): see Scheduled runs.
- Ask for the blog title/URL only if it cannot be found in the request.

## Fixed references
- Skill root: the folder holding this file. Scripts in `scripts/`, reference in `references/`, brand assets in `assets/` (`harness-logo.svg` and `templates/grid-*.svg`, already exported from the brand Figma templates; the renderer warns if the logo is missing).
- Work in a scratch output folder per blog: `<scratch>/<blog-slug>/` holds `spec.json` and `out/`. Never write into the skill folder except `assets/`.
- Social title: `STK Bureau Serif` Book 68px, 118% line height, -3% tracking (the renderer applies this, with a serif fallback if the font is not installed; say so if it fell back). Break into 2-3 lines, about 21-24 characters per line max, sentence case, wording of the blog title or a shortened version, joined with `\n` in `title`. Same title on all three options.
- Live blog cards (harness.io/blog) render 384x216 with object-fit cover, so keep the art inside the central 16:9 safe area (the renderer's art boxes already do).
- Drive: parent folder `1x9Hmouxx83C0wFuyO-bYC2kbNbnELgUN` (shared drive "10. Blog assets automation").

## Workflow
1. **Read the request.** Asana: get the task (+ parent, attachments, comments). Extract blog title, published URL (fetch it; if fetching is blocked, use the title, a pasted draft or ask) or Google Doc, requestor, deadline, direction. Embargoed/unpublished security posts: keep CVE numbers and exploit nicknames out of images, file names, folder names and comments; use the title only.
2. **Idea.** Write the post's idea in ONE sentence, from its mechanism, not its topic label. List its key nouns (things, actors, states) and turn each into an element. Check what was made recently (the Drive folder listing, if available) so the idea or layout is not a repeat.
3. **Red decision** (Visual language) and state it.
4. **Plan three options** (Option rules): a complexity tier, a theme and a layout for each.
5. **Write `spec.json`** (format in `references/spec.md`, start from `examples/pipeline-failure.json` or the tested scenes below). Think in the iso grid: place cubes on integer-ish x,y, put links on the floor, float icons about 1.5 units above cubes.
6. **Render:** `node <skill>/scripts/render.mjs <scratch>/<slug>/spec.json --out <scratch>/<slug>/out`. Fix any error and read every entry in `warnings` (title/art overlap, missing logo, no rasterizer).
7. **QA.** Look at the social card and header PNG of every option (and the thumbnail of at least the recommended one); `out/contact-sheet.html` shows all of them. Check: title not touching art, nothing clipped, nothing floating off a plane, shields small and seated, red only where meant, art balanced, links connect real elements, options clearly different, legible at 384px wide. Fix the spec and re-render (`--only B` for one option); re-check once. Common fixes: icons colliding with a neighbouring cube (move the icon up or the cube), links crossing cubes (route on free floor), scene too sparse for its tier (add elements) or too crowded for simple.
8. **Recommend** one option (rules below) and note it in the report.
9. **Deliver** the recommended option (Export and delivery).
10. **Phase 1 comment** (below).
11. **Phase 2** when the stakeholder answers (below).
12. **Report** to the user in 2-3 sentences with links/paths and any caveats (font fallback, logo placeholder, no visual QA).

## Option rules (the three must differ)
| | complexity tier | elements | typical use |
|---|---|---|---|
| A | simple | 2-5 elements, one clear idea, few links | calm, bold, reads at 384px |
| B | medium | 5-9 elements, links, one invented shape | default recommendation |
| C | rich | 9+ elements, a field/cluster, invented shapes, several cube kinds | showcase |
- Three different themes across A/B/C: `light`, `neutral`, `dark`. Rotate which tier gets which theme between requests so the recommended option is not always the same color. The dark theme applies to header and thumbnail only; the renderer keeps the social card light automatically.
- Vary layout, not only color: three different layout patterns (row/pipeline, rhombus/hub, field/grid, stack, gate/flow, before/after split, cluster on plates). Options may use the same idea at different detail, or a different angle on it; prefer different angles when the post has two stories.
- Red follows the Red decision in all three options; do not add red to one option just for variety.

## Recommendation rules
Pick ONE option and give a one-sentence reason. Prefer the option that: (1) reads clearly at 384x216 and in the 1200x630 social crop, (2) expresses the post's main idea most directly, (3) is not visually similar to the last 3-4 published images, (4) has a clean social card (title clear of the art). Default to the medium option (B) unless another is clearly stronger. Never recommend an option that failed QA or was not visually checked when another was. The recommendation must be safe to ship with no further input.

## Visual language (3.0)
- Isometric light-blue solids with thin outlines, dashed blueprint grid, serif title left on the social card, logo bottom-left (all drawn by the renderer).
- Tokens (built into the renderer): stroke #00ADE4, navy #034C76, light blue #D2F0FF, mid #89D9F6, grey #ECF0F4, off-white #FAFAFA, pink gradient #FFCDD0 -> #EF6B73 with red stroke #F83D3E and dot #FA2425. Themes: light bg #D2F0FF grid #54C8EF; neutral bg #FAFAFA grid #D5D5D5; dark bg #034C76 grid #1E6890.
- Blue = normal/safe/the product. Pink + red = flaw, threat, failure, leak. **Red is an accent, not a default.**
- Red decision: use red ONLY when the post's core story is a problem to fear or fix (vulnerability, outage, failure, leak, bug, attack, risk, bad-vs-good). Use NO red for launches, features, how-tos, integrations, events, roundups, thought leadership, best practices, performance or cost wins. Mixed posts default to no red, with at most one small pink element for the problem it replaces. In a problem post keep red to ONE element (the failed node, the real finding); do not scatter red icons around neutral elements. Never red just for interest.
- **Shields** only when protection, authorization or access control IS the idea (auth, permissions, authorizers, hardening, policy). Not on every cube. When used: `w` 40 or less, standing ON a slab with its base at least 0.6 unit inside every slab edge; never on a cube face. Check in the render that it does not overhang.
- No text baked into the illustration. No AI-generated rasters (do not call image-generation models; the whole point is consistent vector output).
- Meanings of parts (what each cube kind or icon says) are in `references/spec.md`. If no part expresses a noun, invent a shape from slabs, cylinders and ghost versions of existing parts in the same style.

## Tested scenes (a starting vocabulary; adapt, do not copy blindly)
Coordinates are iso units, `x` right-down, `y` left-down.
- **Pipeline with a hidden cause** (CI/CD failure, debugging): see `examples/pipeline-failure.json` (row `blue-solid` -> `layers-filled` -> `red`, a ghost `cyl` with bands in front, `cross` icon above it, red link from the failed cube).
- **Reroute around a failure** (outage, resilience, failover; rhombus): glass `slab` floor, `ghost` cube standby at the back corner, two `blue-solid` clients with `check`, one `red` cube with `warning`, blue floor links from standby to clients, red link to the failed node.
- **Gate / authorization** (access control; the only scene with a shield): caller cubes on one side, a gate from three thin `slab`s (two posts and a lintel), a `glow` agent with `sparkle`, an allowed cube + `check` with a blue link through the gate, a `grey` cube + `x` with a short link that stops at the gate, a small `shield` on the slab.
- **Needle in noise** (alert fatigue, false positives): 4x3 field of small `grey` cubes with a few `x` icons, one `red` cube raised on a small glass plate with `warning`.
- **Build caching**: conveyor of cubes into a banded `cyl` (cache) and `layers-filled` result. **CLI/GitOps**: a panel (thin tall slab) beside cube clusters on plates with dashed links.

## Export and delivery
The renderer already writes final files at native sizes: `social-card-1200x630.png`, `blog-header-1200x400.png`, `blog-thumbnail-1280x720.png`, plus SVGs (scalable, editable). Confirm sizes with `file <png>`. For 2x, render the SVG at double size with the same rasterizer or hand over the SVG.
1. **Local:** copy the recommended option's three PNGs (and SVGs) to a clearly named folder and give the user the path.
2. **Drive** (if a Drive tool exists): in the parent folder create once per blog (search first, never duplicate) `<Blog title> - YYYY-MM-DD` (remove `/ \ :` from the title), then a subfolder `Recommended - Option X` (Phase 1) or `Stakeholder pick - Option Y` (Phase 2 when different). Upload the three PNGs with the host's create-file action (image/png, no conversion to Google formats). Verify the three files exist. Folder links: `https://drive.google.com/drive/folders/<id>`. Create folders one call at a time and retry once if a call reports it did not run. Some Drive tools take a local-file reference or base64 for the upload; follow the tool's own description.
3. Only the recommended option (Phase 1) and the stakeholder's pick (Phase 2) are uploaded; the other options stay in the local output folder (offer them as an attachment or the contact sheet if asked).
4. If Drive upload fails or is unavailable, say so in the comment, keep the PNGs, and tell the user the local path.

## Phase 1 comment (Asana or chat)
Start with the exact line `Blog image options ready - please pick your favorite`, then `(auto-generated draft)` when unattended. Then, in this order:
1. `Recommendation: Option X (<tier>, <theme>) - <one-sentence reason>.`
2. `Devs: you are not blocked. If there is no response by <date, 2 business days out>, use the recommended option. Files are ready here: <Drive subfolder link or path> (social card, blog header, blog thumbnail).`
3. One line per option (`A simple, neutral: ...`, `B medium, light: ...`, `C rich, dark: ...`), each with a one-phrase description of the idea at that tier. Attach the contact sheet or option previews if the host can attach files (Asana attachments, chat images); otherwise say the previews are available on request. Mention SVG sources and 2x on request.
4. The one-sentence idea, `red: yes/none` and why, the title used (confirm wording), and any caveat (title font fallback, logo placeholder).
5. The ask: `Stakeholder: please reply with A, B or C (or a mix, e.g. B art with C colors) and any changes. If you pick a different option I will deliver it and post it here.` @-mention the requestor in Asana with `<a data-asana-gid="<user gid>"/>` (task creator, or parent task creator/assignee when the subtask has none); use `html_text`.

## Phase 2: after the stakeholder replies
1. Find the reply: comments after the Phase 1 comment that name an option (A/B/C, first/second/third, "go with", "like", "looks good") or ask for changes.
2. Picks the recommended option / approves it: post `Final blog images: Option X confirmed` with the files link. Nothing else to upload.
3. Picks a different option with no or trivial changes: apply trivial changes in the spec (title wording, small move), re-render that option, deliver to a `Stakeholder pick - Option Y` subfolder, then post a comment starting `Final blog images ready` with `Final = Option Y`, the link, file names, and a clear note to devs that this supersedes the recommendation. (Spec and out folders from Phase 1 may be gone in a scheduled run: regenerate by re-reading the options described in the Phase 1 comment, or ask the user to re-run Phase 1 if the scene cannot be rebuilt faithfully. Prefer attaching `spec.json` to the Phase 1 comment so it can be reused.)
4. Asks for real design changes: edit the spec, render `Option X v2`, post it, ask for a quick confirm, and state that devs keep using the recommendation unless told otherwise.
5. Reply unclear: ask one short follow-up comment; do not guess. Devs remain on the recommendation.
6. Never complete the task or change status/assignee.

## Scheduled runs (unattended)
Both phases run from the same daily job. For every candidate task (see the schedule prompt for how tasks are found):
- No pipeline comment yet -> Phase 1 (options, recommendation, delivery of the recommended option, comment marked `(auto-generated draft)`; attach `spec.json`).
- Has the Phase 1 line, no `Final blog images` comment after it, and a newer comment from a stakeholder -> Phase 2. Unclear reply -> list under `needs a human look`.
- Has the Phase 1 line and no reply -> do nothing (devs already have the recommendation); list under `waiting on stakeholder` with the days waited.
- Older single-option comments (`Draft blog images ready for review`) are legacy: leave them alone and list them.
Max 5 tasks per run. Never change status, assignee, due date or completion. No Slack posts. Skip TEST tasks. A scheduled run without image viewing ability must not post: list the tasks under `needs a human look` instead.

## Model-portability notes
- The only model-specific skill is writing a valid spec and judging the render. Keep specs small (under about 30 items) and re-render often; the script reports bad kinds, empty scenes and title overlap instead of failing silently.
- If a weaker model's first spec looks wrong, start from `examples/pipeline-failure.json`, change kinds, positions and the title, and iterate on the render rather than writing from scratch.
- Do not rely on tool names from any specific vendor, on Figma MCP, or on a particular skill being installed.

## Rules
- Never overwrite the brand assets in `assets/` or edit `scripts/render.mjs` mid-run for a one-off look; extend it only to add a reusable primitive.
- Do not post to Asana or Slack without confirming, unless the user said to auto-post in this run (the scheduled job counts as auto-post to Asana comments only).
- Always three options and always one recommendation; never fewer unless the user asks.
- Devs must never be blocked: the Phase 1 comment always names the default and links its files.
- Keep the post content out of comments for embargoed posts beyond the title.
- Report outcomes faithfully: if a render warning, missing logo/font, skipped visual QA or failed upload applies, say so.
