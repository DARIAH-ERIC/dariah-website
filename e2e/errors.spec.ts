import type { Page } from "@playwright/test";
import type { NextFixture } from "next/experimental/testmode/playwright.js";

import { waitForHydration } from "#/e2e/lib/hydration.ts";
import { expect, test } from "#/e2e/lib/test.ts";

/**
 * Errors are caused with next's test proxy, by failing the server's search request. Searches are never cached, so this
 * works against a production build as well, and the failure cannot outlive the test.
 *
 * Recovering needs the search fixtures, see `#/e2e/fixtures/search.ts`.
 */

/** Fails searches until the returned function is called. */
async function goToFailingPage(page: Page, next: NextFixture): Promise<() => void> {
	let isFailing = true;
	next.onFetch((request) => {
		if (isFailing && new URL(request.url).pathname.endsWith("/documents/search")) {
			/** Not a `5xx`, which the search client retries. */
			return Response.json({ message: "Bad Request" }, { status: 400 });
		}

		return "continue";
	});

	await page.goto("/search?q=lexicography");

	return () => {
		isFailing = false;
	};
}

test.describe("error page", () => {
	test("replaces a page which fails to render, keeping the layout, and focusing the message", async ({
		page,
		next,
	}) => {
		await goToFailingPage(page, next);

		const heading = page.getByRole("heading", { level: 1, name: "Something went wrong" });
		await expect(heading).toBeVisible();
		/** The error replaces the page without a navigation, so focus is moved to it to have it announced. */
		await expect(heading).toBeFocused();
		await expect(page.getByRole("banner")).toBeVisible();
		await expect(page.getByRole("contentinfo")).toBeVisible();
		await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
	});

	test("renders the page again on “Try again”", async ({ page, next }) => {
		const recover = await goToFailingPage(page, next);

		const retry = page.getByRole("button", { name: "Try again" });
		await waitForHydration(retry);
		recover();
		await retry.click();

		await expect(page.getByRole("heading", { level: 1, name: "Search" })).toBeVisible();
		await expect(page.getByRole("heading", { level: 2, name: "4 results for “lexicography”" })).toBeVisible();
		/**
		 * The retried page is rendered in the browser, where react-aria's strings must be in the bundle - see the locale
		 * optimization in `next.config.ts`. Without them the select throws. Named by its value, then its label.
		 */
		await page.getByRole("button", { name: /\bCategory$/ }).click();
		await expect(page.getByRole("option", { name: "Event" })).toBeVisible();
		await expect(page.getByRole("heading", { level: 1, name: "Something went wrong" })).toBeHidden();
	});
});
