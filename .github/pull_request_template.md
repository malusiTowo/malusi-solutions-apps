## Spec

<!-- Notion spec this PR implements. Use "n/a" only for chores with no spec. -->

Notion: <!-- https://www.notion.so/... -->

## Summary

<!-- What changed and why, in a few sentences. -->

## Acceptance criteria

<!-- Copied from the spec. Tick each one this PR meets; say why for any left open. -->

- [ ]

## Testing & fuzzing

<!-- What you ran and what it covered. CI runs all of these; list anything extra. -->

- [ ] `pnpm lint`, `pnpm format`, `pnpm typecheck` pass
- [ ] `pnpm test` passes; new behaviour has unit tests
- [ ] `pnpm test:fuzz` passes; new input-handling or domain logic has a `*.fuzz.test.ts` property
- [ ] `pnpm codegen` leaves no diff (schema or client changes are committed)
- [ ] GraphQL schema changes are backward compatible, or each breaking change is approved in `.github/schema-breaking-approvals.json` with a reason (`schema-compat` job; see CLAUDE.md "GraphQL compatibility")
- [ ] Significant mobile screen changes come with a new or updated Maestro Flow in `apps/<product>/mobile/.maestro/` (or "n/a")
- [ ] Manually verified (describe how, or "n/a"):

## Security review

- [ ] All external input (GraphQL args, webhooks, env) is validated with Effect Schema / `decodeInput` or `@t3-oss/env`
- [ ] Unclassified errors stay masked; no secrets, SQL, or stack traces reach the client or logs
- [ ] Auth: new resolvers use `withAuth` and scope data to the current user
- [ ] Webhooks verify signatures and reject stale timestamps
- [ ] No new dependency with a high/critical advisory or copyleft licence (dependency review job)
- [ ] No secrets committed; new env vars are declared in the deployable's `vite.config.ts` and Infisical
