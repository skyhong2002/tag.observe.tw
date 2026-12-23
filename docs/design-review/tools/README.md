# Offline design review

Run at the repository root on the prepared Linux host with Node 24, Next dependencies installed in each checkout, Playwright and Chromium under `pw/`, and Pillow under `venv/`. The private `snapshot-raw/` includes its original index, bodies and reader seed. All three directories live under `TAG_HC_ROOT`.

```bash
export TAG_HC_ROOT="$HOME/.cache/tag-hc3" TMPDIR="$HOME/.cache/tmp"
T=docs/design-review/tools
R="$TAG_HC_ROOT"
"$T/run.sh" "$R/base/web" "$R/sets/baseline"
"$R/venv/bin/python" "$T/make_round.py" "$R/sets/baseline" "$R/rounds/blind-01"
```

The runner scrubs the recording, checks fixtures, waits at the host gates, builds, captures, checks redirects and writes a report. Use a separate checkout and output directory for each build. Repeating the command keeps complete PNG/JSON pairs. To retake selected IDs with the existing build, or to run another checkout on separate ports, use

```bash
SKIP_BUILD=1 RESHOOT=1 "$T/run.sh" "$R/base/web" "$R/sets/baseline" '^(home|eve|nav-open)$'
API_PORT=18570 FRONT_PORT=18571 NEXT_PORT=18572 "$T/run.sh" web "$R/sets/candidate"
```

`build.sh` starts the fixture before building, because prerendered pages read the API at build time. `run-pair.sh WEB_DIR SET_DIR` builds once and captures two halves at the same time when the host has room for two browsers.

The defaults are 18560, 18561 and 18562. The gateway and Next listen on loopback. The browser blocks external requests and uses DNT. The server blocks outbound sockets. News images use deterministic SVGs, including neutral placeholders and about 3% deliberate failures. No publisher images are downloaded. The browser and server use the snapshot time in Taipei. Build time is 30 minutes earlier to exercise regeneration.

`coverage.md` section 4.3 defines the inventory and stars. For `topic-loading`, the runner uses `/topic/setn/` to show the shared loading component because the parallel notes on `/topic/` block streaming. It photographs `ranking-loading` after 1.2 seconds, before its timeout. The runner substitutes a fictional journalist and a public topic for personal examples. It also scrubs two input placeholders at capture time. Review `snapshot/report.json`, the per-shot JSON, `audit.csv`, `audit.md` and `redirects.json` locally. The mobile diagnostic checks sub-44px controls for 24px spacing conflicts and exempts inline prose links. Only the fresh blind folder contains the selected originals, combined sheets and brief.

For manual fixture checks run `node "$T/prepare.mjs"` and `node "$T/fixture-api.mjs"`. On the API port, GET `/__fixture?session=reader&data=normal&writes=ok` resets in-memory edits. Sessions are `out`, `reader`, `admin` and `expired`. Data modes include `empty`, `slow`, `500`, `404` and `429`. Use `writes=fail` for failed edits. The gateway simulates sign-in outcomes and never opens OAuth. The generated counts and article examples are for design review only. Names found in one recording go in `private/scrub-rules.json`, never in this folder. Inspect any new recording for additional private names before sharing screenshots.
