# Maestro Flows (Habitual mobile)

End-to-end UI Flows for `@habitual/mobile`, written for [Maestro](https://maestro.dev).
Each top-level `*.yaml` here is a Flow; `subflows/` holds steps the Flows include and
is never run on its own.

| Flow                           | What it proves                                                                                                                                     |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `create-habit.yaml`            | Tab bar "+" → new-habit modal → a uniquely named habit → that habit is listed on Home.                                                             |
| `create-habit-edge-cases.yaml` | Empty name creates nothing; ✕ discards input; padded names are trimmed; two creates in a row; `habitual://new-habit` deep link; relaunch mid-flow. |

Home lists habits created on this device, marked **Just created** (the API saved it)
or **Not synced** (it could not reach the API). The Flows accept either, so they pass
with or without a running API.

## Run locally (macOS)

1. Install Java 17+ and set `JAVA_HOME`, then the Maestro CLI from the official
   installer: `curl -fsSL "https://get.maestro.mobile.dev" | bash`. Check with
   `maestro --help`.
2. Boot an iOS simulator or Android emulator and install a development build:
   `pnpm --filter @habitual/mobile ios` (or `android`).
3. Optional: `pnpm --filter @habitual/api dev` so creates are saved, not just listed.
4. Run the Flows from the repo root:

   ```sh
   maestro test apps/habitual/mobile/.maestro/
   # or one Flow
   maestro test apps/habitual/mobile/.maestro/create-habit.yaml
   ```

**Clerk.** With no `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`, the app relaxes its auth gate
and the Flows go straight to Home (this is how CI runs). With a key, the Flows sign
in through `subflows/sign-in.yaml`, so pass a **test** account at run time and never
commit it:

```sh
maestro test -e MAESTRO_TEST_EMAIL=qa+maestro@example.com -e MAESTRO_TEST_PASSWORD=... \
  apps/habitual/mobile/.maestro/
```

`pnpm --filter @tooling/maestro flows check` validates every Flow statically (YAML, known
commands, `appId`, `runFlow` targets, at least one assertion, no committed keys) in a
second, without a device.

## Authoring with Maestro MCP

The MCP server ships with the CLI. Add it to your coding agent (for example
`claude mcp add maestro -- maestro mcp`) and let the agent inspect the screen, tap,
type and take screenshots on the running simulator. Once a path works, save it here as
YAML and run it with `maestro test` three times in a row before committing.

**Manual fallback** when MCP isn't available: run `maestro studio` to inspect the
hierarchy and try commands interactively, then write the Flow by hand. Either way:

- Select by `testID` (`id:`) where text is dynamic; the IDs in use are `tab-new-habit`,
  `new-habit-name`, `new-habit-create`, `new-habit-close`, `session-habit`,
  `onboarding-sign-in`, `onboarding-get-started` and `sign-in-*`.
- Make data unique per run (`evalScript: ${output.name = 'X ' + Date.now()}`) and start
  from `subflows/open-home.yaml`, which clears app state.
- Assert the resulting state (the habit on Home), not only that a screen closed.
- Use test data only. Screenshots and recordings are uploaded as CI artifacts.

## CI

`.github/workflows/maestro.yml` runs on PRs touching `apps/*/mobile/**`,
`packages/design/**`, `packages/ui/**` or `tooling/maestro/**`. It builds a release APK,
boots an Android emulator, runs every Flow here, and uploads three artifacts per
product: `maestro-<product>-video` (an `.mp4` of the whole run),
`maestro-<product>-screenshots`, and `maestro-<product>-report` (JUnit + logcat).

During the pilot the job is **report-only**: it is `continue-on-error` and not a
required check. Read its result anyway. A product with no Flows is skipped cleanly.

## Process

- **MSO Builder** commits or updates a Flow in the same PR whenever it significantly
  changes a mobile screen, verifies it on a simulator (via Maestro MCP where possible),
  and notes it under "Testing & fuzzing" in the PR template.
- **MSO QA & Fuzzing** reviews Flows for meaningful assertions, stability and coverage,
  and triages failures and flakes from the CI job.
