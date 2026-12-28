# Changelog

## v0.15.0

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.14.0...v0.15.0)

### 🚀 Enhancements

- Move to dms 0.34, with the corrections of the review ([#436](https://github.com/AntelopeJS/dms-database/pull/436))

### 🔥 Performance

- **query-console:** Read only the newest runs after a run ([#396](https://github.com/AntelopeJS/dms-database/pull/396))
- **connections:** Skip the stored pick when no external database exists ([#397](https://github.com/AntelopeJS/dms-database/pull/397))
- **schemas:** Share the reads of requests that arrive together ([#404](https://github.com/AntelopeJS/dms-database/pull/404))
- **package:** Leave the layer's tests and lockfile out of the package ([#406](https://github.com/AntelopeJS/dms-database/pull/406))
- **health:** Probe one row instead of counting the first table ([#398](https://github.com/AntelopeJS/dms-database/pull/398))
- **ci:** Skip the merged e2e report on green runs ([#403](https://github.com/AntelopeJS/dms-database/pull/403))
- **ci:** Run two e2e workers in each shard ([#400](https://github.com/AntelopeJS/dms-database/pull/400))
- **ci:** Install Chromium's system packages only when a library is missing ([#401](https://github.com/AntelopeJS/dms-database/pull/401))
- **e2e:** Build the dashboard's four bundles in parallel ([#405](https://github.com/AntelopeJS/dms-database/pull/405))
- **ci:** Run the checks and the backend tests in parallel jobs ([#402](https://github.com/AntelopeJS/dms-database/pull/402))
- **instances:** Read every instance at once before reading each one ([#409](https://github.com/AntelopeJS/dms-database/pull/409))
- **health:** Sample no table for what shows no column ([#410](https://github.com/AntelopeJS/dms-database/pull/410))
- **schemas:** Sample only the tables a filter or a link leaves ([#413](https://github.com/AntelopeJS/dms-database/pull/413))
- **overview:** List the largest tables without the driver label ([#414](https://github.com/AntelopeJS/dms-database/pull/414))
- **connections:** Read only the selection when the window regains focus ([#417](https://github.com/AntelopeJS/dms-database/pull/417))
- **health:** Count the totals across schemas ([#431](https://github.com/AntelopeJS/dms-database/pull/431))
- **query:** Ask the database for no more rows than a run shows ([#418](https://github.com/AntelopeJS/dms-database/pull/418))
- **diagram:** Ask a MongoDB database for no foreign keys ([#421](https://github.com/AntelopeJS/dms-database/pull/421))
- **connections:** Answer a switch of database with the selection alone ([#422](https://github.com/AntelopeJS/dms-database/pull/422))
- **connections:** Ask less of the databases the user is not on ([#423](https://github.com/AntelopeJS/dms-database/pull/423))
- **data:** Read no sample before an edit of a field the row holds ([#429](https://github.com/AntelopeJS/dms-database/pull/429))
- **query:** Answer a run without waiting for the history prune ([#416](https://github.com/AntelopeJS/dms-database/pull/416))
- **query:** Draw the newest 50 runs before the rest of the history ([#420](https://github.com/AntelopeJS/dms-database/pull/420))
- **instances:** Look for the sampled row six instances at a time ([#432](https://github.com/AntelopeJS/dms-database/pull/432))
- **health:** Ask for the driver beside the probe ([#433](https://github.com/AntelopeJS/dms-database/pull/433))
- **connections:** Stop waiting for a silent external database ([#434](https://github.com/AntelopeJS/dms-database/pull/434))

### 🩹 Fixes

- Correct wrong results, hung reads and misleading texts in the console ([#399](https://github.com/AntelopeJS/dms-database/pull/399))
- Repeat no stored diagram write, refuse scalars over JSON and list the granted access ([#407](https://github.com/AntelopeJS/dms-database/pull/407))
- **automation:** Reconnect the table watch at each isolated feed error ([#408](https://github.com/AntelopeJS/dms-database/pull/408))
- **connections:** Keep describing a large external catalog ([#415](https://github.com/AntelopeJS/dms-database/pull/415))
- Answer six backend reads right after a bad cell, a failure or a typo ([#419](https://github.com/AntelopeJS/dms-database/pull/419))
- **diagram:** Keep a stored layout the page could not read ([#424](https://github.com/AntelopeJS/dms-database/pull/424))
- **data:** Fix nine wrong answers of the data browser and the Overview ([#425](https://github.com/AntelopeJS/dms-database/pull/425))
- **query:** Fix seven faults of the query console ([#426](https://github.com/AntelopeJS/dms-database/pull/426))

### 📦 Build

- **deps:** Update the AntelopeJS module locks ([#395](https://github.com/AntelopeJS/dms-database/pull/395))
- **deps:** Update the AntelopeJS module locks ([#428](https://github.com/AntelopeJS/dms-database/pull/428))

### 🏡 Chore

- **deps:** Update dependency @antelopejs/core to v1.27.1 ([#394](https://github.com/AntelopeJS/dms-database/pull/394))
- **deps:** Update non-major dependencies ([#412](https://github.com/AntelopeJS/dms-database/pull/412))
- **deps:** Update dependency @antelopejs/interface-api to v0.4.2 ([#411](https://github.com/AntelopeJS/dms-database/pull/411))

### ✅ Tests

- Make checks, titles and fixtures say what they verify ([#427](https://github.com/AntelopeJS/dms-database/pull/427))
- Drop the unit tests another test already covers ([b5a5b6c](https://github.com/AntelopeJS/dms-database/commit/b5a5b6caa1688327248e858ff83ad23578a076aa))
- **e2e:** Fold repeated journeys and stop waiting for nothing ([ba2b853](https://github.com/AntelopeJS/dms-database/commit/ba2b85379ce0c21e5078fce6363fa44de7642f52))

#### ⚠️ Breaking Changes

- Move to dms 0.34, with the corrections of the review ([#436](https://github.com/AntelopeJS/dms-database/pull/436))

  - **Update this module together with `@antelopejs/dms` 0.34**,
  `@antelopejs/interface-dms` 0.24 and `@antelopejs/core` 1.27.2.

### ❤️ Contributors

- Antony Rizzitelli

## v0.14.0

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.13.0...v0.14.0)

### 🚀 Enhancements

- Run on dms 0.33.0 and interface-dms 0.23.0 ([#393](https://github.com/AntelopeJS/dms-database/pull/393))

### 🩹 Fixes

- **schemas:** Open the console on the project's own schema ([#388](https://github.com/AntelopeJS/dms-database/pull/388))
- **query-console:** Export text cells to CSV as text ([#392](https://github.com/AntelopeJS/dms-database/pull/392))

### 📖 Documentation

- Go from 11 database pages to 5 ([#389](https://github.com/AntelopeJS/dms-database/pull/389))

### 🏡 Chore

- **deps:** Update antelopejs packages ([#386](https://github.com/AntelopeJS/dms-database/pull/386))

#### ⚠️ Breaking Changes

- Run on dms 0.33.0 and interface-dms 0.23.0 ([#393](https://github.com/AntelopeJS/dms-database/pull/393))

### ❤️ Contributors

- Antony Rizzitelli

## v0.13.0

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.12.2...v0.13.0)

### 🚀 Enhancements

- **query:** The console interprets queries ([#381](https://github.com/AntelopeJS/dms-database/pull/381))
- Run on dms 0.32.0 and interface-dms 0.22.0 ([#387](https://github.com/AntelopeJS/dms-database/pull/387))

### 🔥 Performance

- **data:** Render only the cells of the grid that change ([#377](https://github.com/AntelopeJS/dms-database/pull/377))
- **diagram:** Draw only the tables and arrows in view ([#376](https://github.com/AntelopeJS/dms-database/pull/376))
- **diagram:** Measure a row of tables once as they join it ([#379](https://github.com/AntelopeJS/dms-database/pull/379))
- **diagram:** Draw the diagram once per drop ([#384](https://github.com/AntelopeJS/dms-database/pull/384))
- **diagram:** Redraw only what a drop changes ([#385](https://github.com/AntelopeJS/dms-database/pull/385))

### 🩹 Fixes

- **package:** Leave the generated frontend types out of the npm package ([#380](https://github.com/AntelopeJS/dms-database/pull/380))
- **query:** Count instance operations as writes ([#382](https://github.com/AntelopeJS/dms-database/pull/382))
- **query:** Run callbacks that return a record ([#383](https://github.com/AntelopeJS/dms-database/pull/383))

### 📦 Build

- **deps:** Update the AntelopeJS module locks ([#378](https://github.com/AntelopeJS/dms-database/pull/378))

### 🏡 Chore

- Org performance gains ([#373](https://github.com/AntelopeJS/dms-database/pull/373))
- **lint:** Drop the suppression budgets already at zero ([#374](https://github.com/AntelopeJS/dms-database/pull/374))
- **deps:** Update antelopejs packages ([#375](https://github.com/AntelopeJS/dms-database/pull/375))

#### ⚠️ Breaking Changes

- **query:** The console interprets queries ([#381](https://github.com/AntelopeJS/dms-database/pull/381))
- **query:** Count instance operations as writes ([#382](https://github.com/AntelopeJS/dms-database/pull/382))
- Run on dms 0.32.0 and interface-dms 0.22.0 ([#387](https://github.com/AntelopeJS/dms-database/pull/387))

### ❤️ Contributors

- Antony Rizzitelli

## v0.12.2

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.12.1...v0.12.2)

### 🩹 Fixes

- **ci:** Ignore the staging siblings of frontend-vue/.dms-types ([#370](https://github.com/AntelopeJS/dms-database/pull/370))

### 📦 Build

- **deps:** Update the AntelopeJS module locks ([#371](https://github.com/AntelopeJS/dms-database/pull/371))

### ❤️ Contributors

- Antony Rizzitelli

## v0.12.1

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.12.0...v0.12.1)

### 🩹 Fixes

- **deps:** Fix the registry drift ([#362](https://github.com/AntelopeJS/dms-database/pull/362))

### 📦 Build

- **deps:** Update the AntelopeJS module locks ([#361](https://github.com/AntelopeJS/dms-database/pull/361))
- **deps:** Update the AntelopeJS module locks ([#367](https://github.com/AntelopeJS/dms-database/pull/367))

### 🏡 Chore

- **deps:** Update antelopejs packages ([#358](https://github.com/AntelopeJS/dms-database/pull/358))
- **deps:** Update antelopejs packages ([#359](https://github.com/AntelopeJS/dms-database/pull/359))
- **deps:** Update non-major dependencies ([#365](https://github.com/AntelopeJS/dms-database/pull/365))
- **deps:** Update node.js types ([#364](https://github.com/AntelopeJS/dms-database/pull/364))
- **deps:** Update pnpm to v10.34.10 ([#366](https://github.com/AntelopeJS/dms-database/pull/366))
- **deps:** Pin released interface-dms 0.21.5 and dms 0.31.13 ([#369](https://github.com/AntelopeJS/dms-database/pull/369))

### ✅ Tests

- Give the user-data contract bystander a name ([#363](https://github.com/AntelopeJS/dms-database/pull/363))
- **user-data:** Pass the contract subject's name to userOf ([#368](https://github.com/AntelopeJS/dms-database/pull/368))

### ❤️ Contributors

- Antony Rizzitelli

## v0.12.0

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.11.0...v0.12.0)

### 🩹 Fixes

- Design systems that restyle shape, type, shell and charts, with… ([#360](https://github.com/AntelopeJS/dms-database/pull/360))

### 📦 Build

- **deps:** Update the AntelopeJS module locks ([#352](https://github.com/AntelopeJS/dms-database/pull/352))

### 🏡 Chore

- **deps:** Update antelopejs packages ([#347](https://github.com/AntelopeJS/dms-database/pull/347))
- **frontend-vue:** Design systems that restyle shape, type, shell and… ([#356](https://github.com/AntelopeJS/dms-database/pull/356))

### ❤️ Contributors

- Antony Rizzitelli

## v0.11.0

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.10.1...v0.11.0)

### 🩹 Fixes

- **deps:** Accept interface-dms 0.21.0 and dms 0.31.1 ([#351](https://github.com/AntelopeJS/dms-database/pull/351))

### ❤️ Contributors

- Antony Rizzitelli

## v0.10.1

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.10.0...v0.10.1)

### 🩹 Fixes

- **diagram:** Mockup UX rework in dms: side panels with a rail that… ([#349](https://github.com/AntelopeJS/dms-database/pull/349))

### 🏡 Chore

- **deps:** Update dependency @antelopejs/tooling-configs to v0.11.9 ([#348](https://github.com/AntelopeJS/dms-database/pull/348))

### ❤️ Contributors

- Antony Rizzitelli

## v0.10.0

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.9.1...v0.10.0)

### 🏡 Chore

- **deps:** Dms, dms-frontend and api ready to release together on… ([#343](https://github.com/AntelopeJS/dms-database/pull/343))
- **deps:** Dms, dms-frontend and api ready to release together on… ([#345](https://github.com/AntelopeJS/dms-database/pull/345))

### ❤️ Contributors

- Antony Rizzitelli

## v0.9.1

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.9.0...v0.9.1)

### 🩹 Fixes

- Erase a deleted user's saved queries and database selection ([#339](https://github.com/AntelopeJS/dms-database/pull/339))

### 🏡 Chore

- **deps:** Update dependency @antelopejs/tooling-configs to v0.11.7 ([#332](https://github.com/AntelopeJS/dms-database/pull/332))
- **deps:** Update dependency @antelopejs/tooling-configs to v0.11.8 ([#341](https://github.com/AntelopeJS/dms-database/pull/341))

### 🤖 CI

- Resolve every job's runner with the convention's expressions ([#340](https://github.com/AntelopeJS/dms-database/pull/340))

### ❤️ Contributors

- Antony Rizzitelli

## v0.9.0

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.8.2...v0.9.0)

### 🚀 Enhancements

- Promote work/2026-12-11-the-mockup-viewer-answers-the-partner-s-2dd5f0ae to main ([#336](https://github.com/AntelopeJS/dms-database/pull/336))

### 🩹 Fixes

- Load without the optional DMS builder package ([#334](https://github.com/AntelopeJS/dms-database/pull/334))
- **deps:** Update interface-dms to 0.19, interface-dms-builder to 0.7 and dms to 0.28 ([#337](https://github.com/AntelopeJS/dms-database/pull/337))

### ❤️ Contributors

- Antony Rizzitelli

## v0.8.2

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.8.1...v0.8.2)

### 💅 Refactors

- **frontend:** Check frontend-vue with Knip and drop its dead exports ([#325](https://github.com/AntelopeJS/dms-database/pull/325))

### 📖 Documentation

- Drop AGENTS.md lines a check or script already states ([#326](https://github.com/AntelopeJS/dms-database/pull/326))

### 📦 Build

- **deps:** Depend on the stable tooling-configs 0.11.1 ([#327](https://github.com/AntelopeJS/dms-database/pull/327))
- **deps:** Depend on tooling-configs 0.11.2 and sync its guardrails ([#328](https://github.com/AntelopeJS/dms-database/pull/328))
- **deps:** Update the AntelopeJS module locks ([#330](https://github.com/AntelopeJS/dms-database/pull/330))
- **deps:** Run knip in full in checks on tooling-configs 0.11.4 ([#331](https://github.com/AntelopeJS/dms-database/pull/331))

### 🏡 Chore

- **deps:** Update antelopejs packages ([#309](https://github.com/AntelopeJS/dms-database/pull/309))

### ✅ Tests

- Use a 32-byte JWT secret in the test DMS ([#329](https://github.com/AntelopeJS/dms-database/pull/329))

### ❤️ Contributors

- Antony Rizzitelli

## v0.8.1

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.8.0...v0.8.1)

### 🚀 Enhancements

- **diagram:** Fade unrelated relation lines on table selection ([#322](https://github.com/AntelopeJS/dms-database/pull/322))

### 📦 Build

- **deps:** Update the AntelopeJS module locks ([#324](https://github.com/AntelopeJS/dms-database/pull/324))

### 🤖 CI

- **e2e:** Run the merge queue's twelve e2e shards on every pull request ([#321](https://github.com/AntelopeJS/dms-database/pull/321))

### ❤️ Contributors

- Antony Rizzitelli

## v0.8.0

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.7.1...v0.8.0)

### 🚀 Enhancements

- **automation:** Database read, saved query, health and diff nodes ([#233](https://github.com/AntelopeJS/dms-database/pull/233))
- Promote work/2026-12-04-dms-mockup-ux-problems-in-panel-toggles-caaffeec to main ([#301](https://github.com/AntelopeJS/dms-database/pull/301))

### 🩹 Fixes

- **query:** Answer malformed console bodies with translation keys ([#303](https://github.com/AntelopeJS/dms-database/pull/303))
- **history:** Forget the query history of a deleted user ([#316](https://github.com/AntelopeJS/dms-database/pull/316))
- **deps:** Pin interface-dms-automation 0.7.5-next.265.gf36c2eb and name the test origins ([#317](https://github.com/AntelopeJS/dms-database/pull/317))
- Promote work/2026-12-04-design-system-rollout-land-alessaloisio-63196624 to main ([#300](https://github.com/AntelopeJS/dms-database/pull/300))

### 📦 Build

- **deps:** Lock dms 0.25.10 and dms-frontend 0.11.18 ([#293](https://github.com/AntelopeJS/dms-database/pull/293))
- **deps:** Update tooling-configs to 0.10.20 and sync ([#294](https://github.com/AntelopeJS/dms-database/pull/294))
- **deps:** Update tooling-configs to 0.10.21 and sync ([#296](https://github.com/AntelopeJS/dms-database/pull/296))

### 🏡 Chore

- **deps:** Update antelopejs packages ([#291](https://github.com/AntelopeJS/dms-database/pull/291))
- **deps:** Update antelopejs tooling configs ([#298](https://github.com/AntelopeJS/dms-database/pull/298))
- Promote work/2026-12-06-fix-the-bugs-and-gaps-found-in-the-2026-93556d1c to main ([#315](https://github.com/AntelopeJS/dms-database/pull/315))

### 🤖 CI

- Name matrix jobs by OS and resolve the runners once ([#288](https://github.com/AntelopeJS/dms-database/pull/288))

### ❤️ Contributors

- Antony Rizzitelli
- Thomas

## v0.7.1

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.7.0...v0.7.1)

### 🩹 Fixes

- **lint:** Satisfy antelopejs(no-inherited-key-lookup) ([#286](https://github.com/AntelopeJS/dms-database/pull/286))

### 📦 Build

- **deps:** Move to tooling-configs 0.10.15 and sync runner expressions ([#270](https://github.com/AntelopeJS/dms-database/pull/270))
- **deps:** Update the AntelopeJS module locks ([#249](https://github.com/AntelopeJS/dms-database/pull/249))
- **deps:** Update the AntelopeJS module locks ([#272](https://github.com/AntelopeJS/dms-database/pull/272))
- Typecheck every tsconfig project ([#282](https://github.com/AntelopeJS/dms-database/pull/282))
- **deps:** Update the AntelopeJS module locks ([#278](https://github.com/AntelopeJS/dms-database/pull/278))

### 🏡 Chore

- **deps:** Update non-major dependencies ([#257](https://github.com/AntelopeJS/dms-database/pull/257))
- **deps:** Update node.js types ([#276](https://github.com/AntelopeJS/dms-database/pull/276))
- **deps:** Update antelopejs packages and relock for core 1.25 ([#279](https://github.com/AntelopeJS/dms-database/pull/279))
- **deps:** Update dependency @antelopejs/api to v1.7.11 ([#280](https://github.com/AntelopeJS/dms-database/pull/280))
- **deps:** Update dependency mongodb to v7 ([#281](https://github.com/AntelopeJS/dms-database/pull/281))
- **deps:** Update non-major dependencies ([#283](https://github.com/AntelopeJS/dms-database/pull/283))
- **deps:** Update antelopejs packages ([#284](https://github.com/AntelopeJS/dms-database/pull/284))

### ❤️ Contributors

- Antony Rizzitelli

## v0.7.0

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.6.6...v0.7.0)

### 🔥 Performance

- **ci:** Run the repo's own jobs on Blacksmith 4 vCPU ([#252](https://github.com/AntelopeJS/dms-database/pull/252))
- **e2e:** Kill the previous journey's backend instead of waiting for its exit ([#253](https://github.com/AntelopeJS/dms-database/pull/253))
- **ci:** Run every e2e journey in twelve shards ([#255](https://github.com/AntelopeJS/dms-database/pull/255))
- **ci:** Balance the e2e shards by recorded journey time ([#259](https://github.com/AntelopeJS/dms-database/pull/259))

### 📦 Build

- **deps:** Enforce a 24 h minimumReleaseAge in the Vue layer ([#240](https://github.com/AntelopeJS/dms-database/pull/240))
- **deps:** Refresh the AntelopeJS module locks ([#241](https://github.com/AntelopeJS/dms-database/pull/241))
- **deps:** Drop the vite override and lock dms-frontend 0.11.11 ([#251](https://github.com/AntelopeJS/dms-database/pull/251))
- **ci:** Sync tooling-configs 0.10.13 ([#260](https://github.com/AntelopeJS/dms-database/pull/260))
- **ci:** Sync tooling-configs 0.10.14 ([#267](https://github.com/AntelopeJS/dms-database/pull/267))
- **deps:** Require @antelopejs/dms-frontend 0.11.11 and @antelopejs/dms 0.25 ([#268](https://github.com/AntelopeJS/dms-database/pull/268))

### 🏡 Chore

- **deps:** Update codemirror ([#243](https://github.com/AntelopeJS/dms-database/pull/243))
- **deps:** Update dependency @antelopejs/core to v1.24.8 ([#244](https://github.com/AntelopeJS/dms-database/pull/244))
- **deps:** Update dependency @intlify/message-compiler to v11.4.23 ([#245](https://github.com/AntelopeJS/dms-database/pull/245))
- **deps:** Update dependency eslint to v9.39.5 ([#248](https://github.com/AntelopeJS/dms-database/pull/248))
- **deps:** Update dependency @vitejs/plugin-vue to v6.0.11 ([#247](https://github.com/AntelopeJS/dms-database/pull/247))
- **deps:** Update antelopejs tooling configs ([#256](https://github.com/AntelopeJS/dms-database/pull/256))
- **deps:** Update actions/cache action to v6 ([#258](https://github.com/AntelopeJS/dms-database/pull/258))
- **deps:** Update actions/checkout action to v7 ([#261](https://github.com/AntelopeJS/dms-database/pull/261))
- **deps:** Update actions/setup-java action to v6 ([#262](https://github.com/AntelopeJS/dms-database/pull/262))
- **deps:** Update actions/setup-node action to v7 ([#263](https://github.com/AntelopeJS/dms-database/pull/263))
- **deps:** Update dependency eslint to v10 ([#264](https://github.com/AntelopeJS/dms-database/pull/264))
- **deps:** Update antelopejs packages ([#254](https://github.com/AntelopeJS/dms-database/pull/254))
- **deps:** Move to dms 0.25 and interface-dms 0.17.3 ([#265](https://github.com/AntelopeJS/dms-database/pull/265))

### ✅ Tests

- Give each test and hook 30 s ([#246](https://github.com/AntelopeJS/dms-database/pull/246))
- Give the data reads journeys the loaded-host timeout ([#250](https://github.com/AntelopeJS/dms-database/pull/250))

### 🤖 CI

- **e2e:** Retry a failed journey once in the merge queue and report it as flaky ([#266](https://github.com/AntelopeJS/dms-database/pull/266))

#### ⚠️ Breaking Changes

- **deps:** Require @antelopejs/dms-frontend 0.11.11 and @antelopejs/dms 0.25 ([#268](https://github.com/AntelopeJS/dms-database/pull/268))

### ❤️ Contributors

- Antony Rizzitelli
- dada-sudo

## v0.6.6

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.6.5...v0.6.6)

### 🏡 Chore

- **deps:** Allow interface-dms 0.17 and dms 0.24 ([#239](https://github.com/AntelopeJS/dms-database/pull/239))

### ❤️ Contributors

- Antony Rizzitelli

## v0.6.5

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.6.4...v0.6.5)

### 🩹 Fixes

- **refusals:** Answer every 4xx refusal with a translation key ([#234](https://github.com/AntelopeJS/dms-database/pull/234))

### 🏡 Chore

- **lint:** Adopt tooling-configs 0.10 comment rule ([#232](https://github.com/AntelopeJS/dms-database/pull/232))
- **deps:** Pin dependencies ([#235](https://github.com/AntelopeJS/dms-database/pull/235))
- **deps:** Update dependency @antelopejs/core to v1.24.7 ([#236](https://github.com/AntelopeJS/dms-database/pull/236))
- **deps:** Update dependency mocha to v12.0.3 ([#238](https://github.com/AntelopeJS/dms-database/pull/238))
- **deps:** Update dependency @types/node to v22.20.5 ([#237](https://github.com/AntelopeJS/dms-database/pull/237))

### ❤️ Contributors

- Antony Rizzitelli

## v0.6.4

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.6.3...v0.6.4)

### 📦 Build

- **deps:** Move to interface-dms 0.16 and dms 0.23 ([#231](https://github.com/AntelopeJS/dms-database/pull/231))

### ❤️ Contributors

- Antony Rizzitelli

## v0.6.3

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.6.2...v0.6.3)

### 📦 Build

- **deps:** Move off the dms previews and drop the dms-control names ([#226](https://github.com/AntelopeJS/dms-database/pull/226))

### 🤖 CI

- Re-sync the AntelopeJS pack for the release app ([#227](https://github.com/AntelopeJS/dms-database/pull/227))
- Adopt the shared module lock refresh and checks ([#228](https://github.com/AntelopeJS/dms-database/pull/228))
- Stop forwarding the retired RELEASE_GITHUB_TOKEN ([#229](https://github.com/AntelopeJS/dms-database/pull/229))

### ❤️ Contributors

- Antony Rizzitelli

## v0.6.2

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.6.1...v0.6.2)

### 🩹 Fixes

- **data:** Show undo_failed when an undo restores nothing ([#221](https://github.com/AntelopeJS/dms-database/pull/221))
- **deps:** Depend on the stable @antelopejs/interface-dms and @antelopejs/dms

### 📦 Build

- **deps:** Depend on the interface-dms 0.15 preview for the release train ([#224](https://github.com/AntelopeJS/dms-database/pull/224))

### 🏡 Chore

- Drop the verify-dms-database skill ([#220](https://github.com/AntelopeJS/dms-database/pull/220))

### ✅ Tests

- **e2e:** Cover the verify skill's undriven flows and run the suite in the merge queue ([#217](https://github.com/AntelopeJS/dms-database/pull/217))
- Port the inventory's HTTP journeys to integration tests ([#218](https://github.com/AntelopeJS/dms-database/pull/218))
- Read the feature map from e2e instead of the verify skill ([#219](https://github.com/AntelopeJS/dms-database/pull/219))
- **e2e:** Name DMS auth as the cause of the health route's 500 with MongoDB down ([#222](https://github.com/AntelopeJS/dms-database/pull/222))
- Size mocha timeouts for a loaded host and the Windows runner ([#223](https://github.com/AntelopeJS/dms-database/pull/223))

### ❤️ Contributors

- Antony Rizzitelli

## v0.6.1

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.6.0...v0.6.1)

### 🚀 Enhancements

- **database:** List declared external connections and restyle the database switcher ([#214](https://github.com/AntelopeJS/dms-database/pull/214))

### 🩹 Fixes

- **deps:** Require the latest @antelopejs dependencies ([#215](https://github.com/AntelopeJS/dms-database/pull/215))

### ❤️ Contributors

- Antony Rizzitelli

## v0.6.0

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.5.5...v0.6.0)

### 🚀 Enhancements

- **diagram:** Show the diagram of an external database ([#200](https://github.com/AntelopeJS/dms-database/pull/200))

### 🔥 Performance

- **browse:** Run searches and column filters in the database query ([#201](https://github.com/AntelopeJS/dms-database/pull/201))

### 🩹 Fixes

- **e2e:** Run the playgrounds on dms 0.21 ([#211](https://github.com/AntelopeJS/dms-database/pull/211))

### 📦 Build

- Accept interface-dms-builder 0.6 without SampleDatabaseRows ([#209](https://github.com/AntelopeJS/dms-database/pull/209))
- **deps:** Require dms 0.21 and interface-dms-builder 0.6 ([#213](https://github.com/AntelopeJS/dms-database/pull/213))

### 🤖 CI

- Pick the tier with the shared ci-tier action ([#208](https://github.com/AntelopeJS/dms-database/pull/208))

#### ⚠️ Breaking Changes

- **deps:** Require dms 0.21 and interface-dms-builder 0.6 ([#213](https://github.com/AntelopeJS/dms-database/pull/213))

### ❤️ Contributors

- Antony Rizzitelli

## v0.5.5

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.5.4...v0.5.5)

### 🔥 Performance

- **query:** Stop reading a console query at 1,001 rows ([#206](https://github.com/AntelopeJS/dms-database/pull/206))

### 🩹 Fixes

- **diagram:** Disable Auto layout and Note until the schema has loaded ([#202](https://github.com/AntelopeJS/dms-database/pull/202))

### 🏡 Chore

- Remove the Amp Orb section and scripts ([#199](https://github.com/AntelopeJS/dms-database/pull/199))

### ✅ Tests

- Add a formal target for the access write-back and a journey for external databases ([#204](https://github.com/AntelopeJS/dms-database/pull/204))

### ❤️ Contributors

- Antony Rizzitelli

## v0.5.4

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.5.3...v0.5.4)

### 📦 Build

- Move to the next model with @antelopejs/tooling-configs 0.8 ([#196](https://github.com/AntelopeJS/dms-database/pull/196))

### ✅ Tests

- **e2e:** Run the verify skill's journeys as a Playwright suite in CI ([#195](https://github.com/AntelopeJS/dms-database/pull/195))

### 🤖 CI

- Remove the nightly modules-update workflow ([#194](https://github.com/AntelopeJS/dms-database/pull/194))

### ❤️ Contributors

- Antony Rizzitelli

## v0.5.3

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.5.2...v0.5.3)

### 🩹 Fixes

- **automation:** Drive the table watch end to end and leave the instance tag out of its rows ([#193](https://github.com/AntelopeJS/dms-database/pull/193))

### ❤️ Contributors

- Antony Rizzitelli ([@Upd4ting](http://github.com/Upd4ting))

## v0.5.2

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.5.1...v0.5.2)

### 💅 Refactors

- **diagram:** Save a layout with one conflict insert on mongodb 1.8.2 ([#191](https://github.com/AntelopeJS/dms-database/pull/191))

### 📦 Build

- **deps:** Accept @antelopejs/interface-database-catalog 0.1 ([#192](https://github.com/AntelopeJS/dms-database/pull/192))

### ❤️ Contributors

- Antony Rizzitelli ([@Upd4ting](http://github.com/Upd4ting))

## v0.5.1

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.5.0...v0.5.1)

### 🚀 Enhancements

- **data:** Say a capped page of an external database reads only the first 10,000 rows ([#182](https://github.com/AntelopeJS/dms-database/pull/182))

### 🩹 Fixes

- **release:** Keep the README's module range in step with the release ([#181](https://github.com/AntelopeJS/dms-database/pull/181))
- **connections:** Write a malformed configured access back as the project gave it ([#184](https://github.com/AntelopeJS/dms-database/pull/184))
- **data:** Drop the instance labels on an external database ([#183](https://github.com/AntelopeJS/dms-database/pull/183))
- **data:** Drop the instance from the sample row's position on an external database ([#185](https://github.com/AntelopeJS/dms-database/pull/185))
- **connections:** Write a null external connection entry back as an empty one ([#186](https://github.com/AntelopeJS/dms-database/pull/186))
- **data:** Drop the browser tabs kept on another database when they load ([#180](https://github.com/AntelopeJS/dms-database/pull/180))
- **data:** Keep the recently opened tables per database ([#187](https://github.com/AntelopeJS/dms-database/pull/187))
- **connections:** Answer an access change the builder refuses with the builder's reason ([#188](https://github.com/AntelopeJS/dms-database/pull/188))
- **connections:** Show the switcher's and the access switch's refusals as translated sentences ([#189](https://github.com/AntelopeJS/dms-database/pull/189))
- **data:** Answer the Data browser's and the relation routes' refusals with translated sentences ([#190](https://github.com/AntelopeJS/dms-database/pull/190))

### ❤️ Contributors

- Antony Rizzitelli ([@Upd4ting](http://github.com/Upd4ting))

## v0.5.0

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.4.4...v0.5.0)

### 🚀 Enhancements

- **connections:** Register the external connections' access with the DMS ([#170](https://github.com/AntelopeJS/dms-database/pull/170))
- **connections:** List external databases and read and write them ([#157](https://github.com/AntelopeJS/dms-database/pull/157))

### 🩹 Fixes

- **frontend:** Look up the console's schemas without type arguments ([#163](https://github.com/AntelopeJS/dms-database/pull/163))
- **deps:** Require interface-database-decorators 0.3.1, the floor @antelopejs/dms needs ([#166](https://github.com/AntelopeJS/dms-database/pull/166))
- **test:** Install the dms version the lockfile pins ([#167](https://github.com/AntelopeJS/dms-database/pull/167))
- **diagram:** Keep one layout row when two saves of a schema race ([#168](https://github.com/AntelopeJS/dms-database/pull/168))
- **test:** Lock dms 0.19.6, the version the decorators floor needs ([#169](https://github.com/AntelopeJS/dms-database/pull/169))
- **connections:** Bound external pages, time out catalogs, hide driver errors and check columns ([#176](https://github.com/AntelopeJS/dms-database/pull/176))
- **data:** Show the read-only access refusal of a save translated ([#172](https://github.com/AntelopeJS/dms-database/pull/172))
- **pages:** Lock the query console and diagram header links on an external database ([#173](https://github.com/AntelopeJS/dms-database/pull/173))
- **frontend:** Name the dms 0.20 components and check every Dms tag the layer uses ([#177](https://github.com/AntelopeJS/dms-database/pull/177))
- **pages:** Hide the recent queries' console link and the Query and Diagram row actions on an external database ([#174](https://github.com/AntelopeJS/dms-database/pull/174))
- **connections:** Lock the inspector's actions, answer its count, hydrate the locked sidebar and say why cells take no edit ([#178](https://github.com/AntelopeJS/dms-database/pull/178))
- **deps:** Require interface-dms-automation 0.7, the one dms-automation 0.11 provides ([#179](https://github.com/AntelopeJS/dms-database/pull/179))

### 💅 Refactors

- Fix the code four suppressions hid and lower their ceilings ([#158](https://github.com/AntelopeJS/dms-database/pull/158))
- **routes:** Read the list and edit query inputs from the request context ([#159](https://github.com/AntelopeJS/dms-database/pull/159))
- **cells:** Label and print a cell through type guards ([#160](https://github.com/AntelopeJS/dms-database/pull/160))
- **query:** Type a query result row as an object ([#161](https://github.com/AntelopeJS/dms-database/pull/161))
- Drop the last two suppressions and narrow a query console fallback row ([#162](https://github.com/AntelopeJS/dms-database/pull/162))

### 📦 Build

- **deps:** ⚠️  Move to interface-database 0.4.0 and every AntelopeJS package's newest minor ([#164](https://github.com/AntelopeJS/dms-database/pull/164))

### ✅ Tests

- **connections:** Pin how config.externalConnections reads a malformed access ([#175](https://github.com/AntelopeJS/dms-database/pull/175))

### 🤖 CI

- Run the CI on Windows in parallel with Linux ([#165](https://github.com/AntelopeJS/dms-database/pull/165))

#### ⚠️ Breaking Changes

- **deps:** ⚠️  Move to interface-database 0.4.0 and every AntelopeJS package's newest minor ([#164](https://github.com/AntelopeJS/dms-database/pull/164))

### ❤️ Contributors

- Antony Rizzitelli ([@Upd4ting](http://github.com/Upd4ting))

## v0.4.4

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.4.3...v0.4.4)

### 🔥 Performance

- **schemas:** Sample a table's columns across instances in one query ([#153](https://github.com/AntelopeJS/dms-database/pull/153))
- **query:** Render each result row's data browser link as a ULink ([#154](https://github.com/AntelopeJS/dms-database/pull/154))

### 📦 Build

- **deps:** Bump @antelopejs/tooling-configs to 0.5.0 ([#152](https://github.com/AntelopeJS/dms-database/pull/152))
- **deps:** Bump @antelopejs/tooling-configs to 0.5.1 ([#156](https://github.com/AntelopeJS/dms-database/pull/156))

### 🤖 CI

- **modules-update:** Refresh antelope-lock/ through the shared workflow ([#151](https://github.com/AntelopeJS/dms-database/pull/151))

### ❤️ Contributors

- Antony Rizzitelli ([@Upd4ting](http://github.com/Upd4ting))

## v0.4.3

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.4.2...v0.4.3)

### 🔥 Performance

- **verify:** Stop journeys waiting out timeouts on a passing run ([#136](https://github.com/AntelopeJS/dms-database/pull/136))
- **verify:** Wait on hydration and stillness instead of fixed sleeps ([#137](https://github.com/AntelopeJS/dms-database/pull/137))

### 🩹 Fixes

- **browse:** Accept only declared table names in resolveTable and describeUnknownQueryTarget ([#139](https://github.com/AntelopeJS/dms-database/pull/139))
- **frontend:** Let the JSON cell editor fill the drawer's height ([#146](https://github.com/AntelopeJS/dms-database/pull/146))
- **diagram:** Select and centre the table a cross-schema chip opens ([#143](https://github.com/AntelopeJS/dms-database/pull/143))
- **overview:** Show a dash for the database name when driverLabel is unset ([#147](https://github.com/AntelopeJS/dms-database/pull/147))
- **query:** Show every returned row in the Table view, up to the 1,000-row server cap ([#148](https://github.com/AntelopeJS/dms-database/pull/148))
- **frontend:** Match the web-mode tests under a dot-directory checkout ([#140](https://github.com/AntelopeJS/dms-database/pull/140))
- **schemas:** List a column named constructor in the inspector and the diagram ([#141](https://github.com/AntelopeJS/dms-database/pull/141))
- **diagram:** Sort tables without relations by name, not by a `__` prefix ([#144](https://github.com/AntelopeJS/dms-database/pull/144))
- **query:** Ask for the table name before every write ([#145](https://github.com/AntelopeJS/dms-database/pull/145))

### 📖 Documentation

- **readme:** Open with the AntelopeJS DMS module kit ([#150](https://github.com/AntelopeJS/dms-database/pull/150))

### 📦 Build

- **deps:** Bump @antelopejs/dms to 0.18.2 and drop verify publish ([#149](https://github.com/AntelopeJS/dms-database/pull/149))

### 🤖 CI

- Cache the test modules and run the layer tests beside the formal check ([#135](https://github.com/AntelopeJS/dms-database/pull/135))

### ❤️ Contributors

- Antony Rizzitelli ([@Upd4ting](http://github.com/Upd4ting))

## v0.4.2

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.4.1...v0.4.2)

### 🚀 Enhancements

- **playground:** Run the playground on PostgreSQL ([#125](https://github.com/AntelopeJS/dms-database/pull/125))
- **skills:** Add the verify-dms-database verification skill ([#111](https://github.com/AntelopeJS/dms-database/pull/111))

### 🩹 Fixes

- **schemas:** Say rows are counted in the picked instance ([#130](https://github.com/AntelopeJS/dms-database/pull/130))
- **browse:** Order unsorted data browser pages by primary key ([#127](https://github.com/AntelopeJS/dms-database/pull/127))
- **browse:** Type data browser columns from the declared field type ([#128](https://github.com/AntelopeJS/dms-database/pull/128))
- **browse:** List declared columns first, in declaration order ([#129](https://github.com/AntelopeJS/dms-database/pull/129))

### 📦 Build

- **deps:** Bump @antelopejs packages to the 2026-11-06 releases ([#134](https://github.com/AntelopeJS/dms-database/pull/134))

### 🏡 Chore

- Remove the .amp directory ([#124](https://github.com/AntelopeJS/dms-database/pull/124))
- **verify:** Remove seeded runs from the verification skill ([#126](https://github.com/AntelopeJS/dms-database/pull/126))
- **ci:** Remove the weekly mutation caller ([#131](https://github.com/AntelopeJS/dms-database/pull/131))

### ✅ Tests

- **verify:** Map declaredFields.ts to the data and schemas features ([#132](https://github.com/AntelopeJS/dms-database/pull/132))

### 🤖 CI

- Call ci-node.yml@v1 ([#133](https://github.com/AntelopeJS/dms-database/pull/133))

### ❤️ Contributors

- Antony Rizzitelli ([@Upd4ting](http://github.com/Upd4ting))

## v0.4.1

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.4.0...v0.4.1)

### 📖 Documentation

- **github:** Send questions and ideas to Discord ([#106](https://github.com/AntelopeJS/dms-database/pull/106))

### 🏡 Chore

- Land the cleanup campaign on main ([#123](https://github.com/AntelopeJS/dms-database/pull/123))

### ❤️ Contributors

- Antony Rizzitelli ([@Upd4ting](http://github.com/Upd4ting))

## v0.4.0

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.3.1...v0.4.0)

### 🚀 Enhancements

- **frontend:** Enforce the backend boundary in production builds ([#72](https://github.com/AntelopeJS/dms-database/pull/72))

### 🩹 Fixes

- **amp:** Start the dev frontend in the playground, and ignore its build ([#61](https://github.com/AntelopeJS/dms-database/pull/61))
- **frontend:** Present API errors through the core contract ([#100](https://github.com/AntelopeJS/dms-database/pull/100))

### 💅 Refactors

- Clean up the tests, comments, types and oversize files ([#71](https://github.com/AntelopeJS/dms-database/pull/71))
- **amp:** Narrow the forwarded location header with a JSDoc type guard ([#74](https://github.com/AntelopeJS/dms-database/pull/74))
- Clear the residual ratchet findings ([#76](https://github.com/AntelopeJS/dms-database/pull/76))

### 📖 Documentation

- **changelog:** Upgrade notes of dms-database 0.3.1 ([#60](https://github.com/AntelopeJS/dms-database/pull/60))
- **readme:** Link the DMS in the opening line ([#92](https://github.com/AntelopeJS/dms-database/pull/92))
- **readme:** Use one Discord invite ([#90](https://github.com/AntelopeJS/dms-database/pull/90))

### 📦 Build

- Adopt the AntelopeJS guardrail pack ([#62](https://github.com/AntelopeJS/dms-database/pull/62))
- **deps:** Bump @antelopejs/tooling-configs to 0.2.17 ([#75](https://github.com/AntelopeJS/dms-database/pull/75))

### 🏡 Chore

- Configure Renovate with the shared preset ([#63](https://github.com/AntelopeJS/dms-database/pull/63))

### ✅ Tests

- **skills:** Add eval cases for dms-database skills ([#64](https://github.com/AntelopeJS/dms-database/pull/64))

### ❤️ Contributors

- Antony Rizzitelli ([@Upd4ting](http://github.com/Upd4ting))
- Alessandro Aloisio ([@alessaloisio](http://github.com/alessaloisio))

## v0.3.1

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.3.0...v0.3.1)

### Upgrade notes

- ⚠️ **Minimum versions raised:** requires `@antelopejs/dms` 0.11 (`>=0.11.0`), `@antelopejs/interface-dms` 0.9 (`>=0.9.0`) and the renderer `@antelopejs/dms-frontend` 0.9 (the frontend layer's `engines` is `>=0.9.0 <0.10.0`: the 0.9 loader refuses an older layer, and an older loader refuses this one). `@antelopejs/interface-database` is floored at `>=0.1.11` and `@antelopejs/interface-database-decorators` at `>=0.1.10`, as interface-dms 0.9 asks. Upgrade the backend, interface and renderer together; on DMS 0.10 or earlier, stay on dms-database 0.3.0 ([#59](https://github.com/AntelopeJS/dms-database/pull/59)).
- No API, configuration or data change.

### 📦 Build

- Run on @antelopejs/dms 0.11 and @antelopejs/dms-frontend 0.9 ([#59](https://github.com/AntelopeJS/dms-database/pull/59))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.3.0

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.2.3...v0.3.0)

### 🚀 Enhancements

- **frontend:** The frontend registration as a pure function, declared as dmsFrontend ([#56](https://github.com/AntelopeJS/dms-database/pull/56))
- **diagram:** Readable auto layout for large schemas, fold very tall tables ([#52](https://github.com/AntelopeJS/dms-database/pull/52))

### 🩹 Fixes

- **data:** Stack the table list above the grid on narrow screens ([#53](https://github.com/AntelopeJS/dms-database/pull/53))
- **overview:** No beta notice, no layout shift ([#51](https://github.com/AntelopeJS/dms-database/pull/51))
- **data:** Open the JSON cell editor in the DMS drawer ([#55](https://github.com/AntelopeJS/dms-database/pull/55))

### 📦 Build

- Run on @antelopejs/dms 0.10 and @antelopejs/dms-frontend 0.8 ([#58](https://github.com/AntelopeJS/dms-database/pull/58))

### ✅ Tests

- Render secret for dms 0.10, api 1.4.0 and core 1.17.0 in the test stack ([#57](https://github.com/AntelopeJS/dms-database/pull/57))

### ❤️ Contributors

- Maxime Westhoven ([@mwesto](http://github.com/mwesto))
- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.2.3

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.2.2...v0.2.3)

### 🩹 Fixes

- **frontend:** Run on @antelopejs/dms-frontend 0.7 ([#54](https://github.com/AntelopeJS/dms-database/pull/54))

### 📖 Documentation

- Clarify learning paths and illustrate real outcomes ([#50](https://github.com/AntelopeJS/dms-database/pull/50))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.2.2

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.2.1...v0.2.2)

### 🩹 Fixes

- Install database frontend from the root workspace ([#47](https://github.com/AntelopeJS/dms-database/pull/47))
- **catalog:** Remove obsolete database beta status ([#49](https://github.com/AntelopeJS/dms-database/pull/49))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.2.1

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.2.0...v0.2.1)

### 🔥 Performance

- **frontend:** Show the rows a save writes in place, without reading the page again ([#44](https://github.com/AntelopeJS/dms-database/pull/44))

### 📖 Documentation

- Add user guide and module skill ([#40](https://github.com/AntelopeJS/dms-database/pull/40))
- Clarify Database integration boundaries and table declarations ([#45](https://github.com/AntelopeJS/dms-database/pull/45))
- Make dense guide sections easier to scan ([#46](https://github.com/AntelopeJS/dms-database/pull/46))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>
- Alessandro Aloisio ([@alessaloisio](http://github.com/alessaloisio))

## v0.2.0

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.1.2...v0.2.0)

### 🚀 Enhancements

- ⚠️  Migrate to DMS 0.9 and renderer 0.6 ([#43](https://github.com/AntelopeJS/dms-database/pull/43))

#### ⚠️ Breaking Changes

- ⚠️  Migrate to DMS 0.9 and renderer 0.6 ([#43](https://github.com/AntelopeJS/dms-database/pull/43))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.1.2

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.1.1...v0.1.2)

### 🤖 CI

- Speed up pipeline ([#38](https://github.com/AntelopeJS/dms-database/pull/38))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.1.1

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.1.0...v0.1.1)

### 🩹 Fixes

- **data:** Build the JSON cell editor from DMS form fields with the required legend ([#36](https://github.com/AntelopeJS/dms-database/pull/36))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.1.0

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.0.14...v0.1.0)

### 🚀 Enhancements

- ⚠️  Port dms-database to dms 0.7 and the v2 design ([#35](https://github.com/AntelopeJS/dms-database/pull/35))

#### ⚠️ Breaking Changes

- ⚠️  Port dms-database to dms 0.7 and the v2 design ([#35](https://github.com/AntelopeJS/dms-database/pull/35))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.0.14

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.0.13...v0.0.14)

### 🩹 Fixes

- **frontend:** Typecheck the layer in CI and fix the SchemaDiagram modifiers type ([#33](https://github.com/AntelopeJS/dms-database/pull/33))

### 🏡 Chore

- **playground:** Open module source ranges ([#32](https://github.com/AntelopeJS/dms-database/pull/32))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.0.13

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.0.12...v0.0.13)

### 🩹 Fixes

- **query:** Fill the panel instead of capping the aside at the viewport ([#31](https://github.com/AntelopeJS/dms-database/pull/31))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.0.12

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.0.11...v0.0.12)

### 🚀 Enhancements

- **frontend-vue:** Declare the @antelopejs/dms-frontend releases the layer supports ([#26](https://github.com/AntelopeJS/dms-database/pull/26))

### ❤️ Contributors

- Alessandro Aloisio ([@alessaloisio](http://github.com/alessaloisio))

## v0.0.11

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.0.10...v0.0.11)

### 🩹 Fixes

- **deps:** Accept compatible 0.x versions of the interface packages ([#23](https://github.com/AntelopeJS/dms-database/pull/23))

### 💅 Refactors

- **pages:** Fill the panel instead of guessing viewport offsets ([#30](https://github.com/AntelopeJS/dms-database/pull/30))

### 🏡 Chore

- **lint:** Check @antelopejs/interface-* ranges ([#29](https://github.com/AntelopeJS/dms-database/pull/29))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>
- Alessandro Aloisio ([@alessaloisio](http://github.com/alessaloisio))

## v0.0.10

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.0.9...v0.0.10)

### 🩹 Fixes

- **db:** Return one page of query history per request and prune only the overflow ([#24](https://github.com/AntelopeJS/dms-database/pull/24))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.0.9

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.0.8...v0.0.9)

### 🩹 Fixes

- **query:** Read the color mode from vueuse and bump @vueuse/core to ^14.3.0 ([#21](https://github.com/AntelopeJS/dms-database/pull/21))

### ❤️ Contributors

- Alessandro Aloisio ([@alessaloisio](http://github.com/alessaloisio))

## v0.0.8

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.0.7...v0.0.8)

### 🩹 Fixes

- **diagram:** Let tables be dragged and draw the relation lines ([#20](https://github.com/AntelopeJS/dms-database/pull/20))

### ❤️ Contributors

- Alessandro Aloisio ([@alessaloisio](http://github.com/alessaloisio))

## v0.0.7

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.0.6...v0.0.7)

### 🩹 Fixes

- Route playground through public gateway ([#13](https://github.com/AntelopeJS/dms-database/pull/13))

### 💅 Refactors

- **build:** Merge tsconfig.build.json into tsconfig.json ([#16](https://github.com/AntelopeJS/dms-database/pull/16))

### 🏡 Chore

- **playground:** Use dms frontend 0.2.1 ([#12](https://github.com/AntelopeJS/dms-database/pull/12))
- **agents:** Install Node 24 in setup script ([#14](https://github.com/AntelopeJS/dms-database/pull/14))

### 🤖 CI

- **release:** Release next from a dedicated branch and restore requireCommits ([#17](https://github.com/AntelopeJS/dms-database/pull/17))
- **release:** Reference the shared release workflows through v1 ([#18](https://github.com/AntelopeJS/dms-database/pull/18))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.0.6

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.0.5...v0.0.6)

### 🩹 Fixes

- **frontend:** Render schema relation labels safely ([#10](https://github.com/AntelopeJS/dms-database/pull/10))

### 🏡 Chore

- Update DMS CLI scripts and dependencies ([#9](https://github.com/AntelopeJS/dms-database/pull/9))
- **orb:** Add playground setup and services ([#11](https://github.com/AntelopeJS/dms-database/pull/11))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.0.5

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.0.4...v0.0.5)

### 💅 Refactors

- **frontend:** Import the SDK through #dms/frontend-module ([#8](https://github.com/AntelopeJS/dms-database/pull/8))

### 🏡 Chore

- Require @antelopejs/core 1.7 ([#6](https://github.com/AntelopeJS/dms-database/pull/6))
- Align community files with the organization defaults ([#7](https://github.com/AntelopeJS/dms-database/pull/7))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.0.4

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.0.3...v0.0.4)

## v0.0.3

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.0.2...v0.0.3)

### 💅 Refactors

- **frontend:** Rename the module-local relative-time helper ([#3](https://github.com/AntelopeJS/dms-database/pull/3))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

## v0.0.2

[compare changes](https://github.com/AntelopeJS/dms-database/compare/v0.0.1...v0.0.2)

### 🏡 Chore

- Regenerate lockfiles against the published DMS packages ([#1](https://github.com/AntelopeJS/dms-database/pull/1))
- **release:** Skip the npm auth pre-flight for trusted publishing ([#2](https://github.com/AntelopeJS/dms-database/pull/2))

### ❤️ Contributors

- Antony Rizzitelli <rizzitelli.antony@pm.me>

