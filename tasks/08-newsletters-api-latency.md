# Handover: slow `GET /api/v1/newsletters` in the knowledge base API

For the knowledge base API maintainers. Measured on 2026-12-10 against `https://knowledgebase-api.dariah.eu`.

## Problem

`GET /api/v1/newsletters` passes every request through to Mailchimp, so it is slow every time it is called:

| Request                         | Time (3 runs)       |
| ------------------------------- | ------------------- |
| `?limit=100&offset=0` (website) | 4.7 s, 5.6 s, 5.4 s |
| `?limit=10`                     | 1.0 s               |

By comparison, other list and detail endpoints answer in 25–150 ms.

## Effect on the website

`/newsletters` lists every sent issue. It fetches them with `limit=100` (`collectAll` in `lib/api/paginate.ts`) and
caches the result with the `hours` profile (`lib/data/newsletters.ts`). Each time that cache entry is filled, the call
takes about 5 s. Request Insights on the website's dev server put it at 5.05 s of a 5.55 s page render.

The website now streams the archive in its own `<Suspense>` boundary, so the rest of the page no longer waits for it.
With a cold cache, the first byte now arrives in 0.2 s, but the archive still takes about 5 s to appear. The website
cannot fix that part.

## Requested change

Serve newsletters without calling Mailchimp on each request. Either of these would do:

1. **Cache the Mailchimp response in the API.** For example, keep it for an hour and refresh it in the background
   (stale-while-revalidate), so no caller waits on Mailchimp.
2. **Store campaigns in the API's own database**, synced on a schedule or by a Mailchimp webhook when a campaign is sent.
   Then the endpoint behaves like the other list endpoints. With option 2, the endpoint could also declare a cache tag
   and send the revalidation webhook when a new issue goes out. The website could then use its long-lived `content`
   cache profile instead of `hours`.

The response shape (`GetNewslettersResponse`: `id`, `subject_line`, `send_time`, `archive_url`, `status`, paginated)
should stay as it is.

## Done when

- `GET /api/v1/newsletters?limit=100` reliably answers in well under 500 ms.
- A newly sent issue shows up within an hour, or immediately via the revalidation webhook with option 2.
