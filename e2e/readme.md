# E2E tests

The suite needs the knowledge base api, and a typesense instance with the e2e fixtures.

## Setup

Use a typesense instance which exists for testing only: `search:fixtures:load` deletes the collections' content.

```sh
pnpm dev:services:up typesense   # set TYPESENSE_PORT / NEXT_PUBLIC_TYPESENSE_PORT if 8108 is taken
pnpm dev:services:setup          # creates the collections, writes the search api key to .env.local
pnpm search:fixtures:load        # e2e/fixtures/search.ts
```

## Run against `next dev`

```sh
E2E_TEST_PROXY=1 pnpm test:e2e
```

Playwright starts the server, unless one is running already. Some tests are flaky here, mostly in webkit, and
`instant()` results only count against a production build.

## Run against a production build

This takes two runs: next's test proxy, which `next.onFetch` needs, turns off the incremental cache, so the server has
no prerendered pages for the `instant()` tests.

```sh
# 1. Without the proxy. Tests which use `next.onFetch` are skipped.
EXPOSE_TESTING_API=1 bun run build && EXPOSE_TESTING_API=1 bun run start
pnpm test:e2e

# 2. With the proxy, only for the tests which use `next.onFetch`.
EXPOSE_TESTING_API=1 E2E_TEST_PROXY=1 bun run start
E2E_TEST_PROXY=1 pnpm test:e2e e2e/newsletters.spec.ts e2e/revalidation.spec.ts e2e/errors.spec.ts
```

The revalidation test for cached api data only runs here, as `next dev` does not cache across requests.

## Good to know

- Set `EXPOSE_TESTING_API=1` for `next start` as well, not only for the build. Without it, `instant()` tests which open a
  page directly pass without checking anything. Never set it, or `E2E_TEST_PROXY=1`, for a real deployment.
- Set `E2E_TEST_PROXY=1` for playwright only when the server has it too. Otherwise the newsletter test sends a real
  subscription to the production api.
- If port 3000 is taken, set `PORT` for both the server and playwright.
- Traces of tests which use `next.onFetch` contain the api access token. Do not upload them from a workflow: the
  repository is public.
