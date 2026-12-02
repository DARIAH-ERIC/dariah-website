import "server-only";

import { cacheLife } from "next/cache";
import * as v from "valibot";

import { env } from "#/configs/env.config.ts";
import { type SearchPage, getSearchEventAction, searchEventSubjects, searchPages } from "#/lib/analytics/search.ts";
import { request } from "#/lib/request/index.ts";

/** How many months the analytics page shows, up to and including the current one. */
export const analyticsMonths = 12;

/** How many days, up to and including today, the analytics page reports searches and filters for. */
export const searchAnalyticsDays = 90;

/** How many days, up to and including today, the analytics page reports the most viewed pages for. */
export const topPagesDays = 90;

/**
 * Pages read from matomo for the most viewed pages, more than the page lists: it only lists those which still exist,
 * see `getTopPages`.
 */
const maxTopPageCandidates = 100;

/**
 * Keywords are only listed when searched in at least this many visits: they are free text, which may say who searched
 * for them, and the analytics page is public.
 */
export const minKeywordVisits = 3;

/** How many keywords, filter values and pages the analytics page lists per table at most. */
export const maxRows = 15;

export interface MonthlyVisits {
	/** `YYYY-MM`, in the time zone of the site in matomo. */
	month: string;
	visits: number;
	/**
	 * `null` when matomo does not process unique visitors for months - see `enable_processing_unique_visitors_month` in
	 * its `config.ini.php`.
	 */
	uniqueVisitors: number | null;
	pageViews: number;
	/**
	 * Searches on the search page and the resource catalogue. `null` for months before the first with any, which are
	 * taken to be before searches were tracked.
	 */
	searches: number | null;
}

/** Matomo answers a failed api call with a `200`, and the error in the body. */
const ErrorResponseSchema = v.object({ result: v.literal("error"), message: v.string() });

const MonthSchema = v.union([
	v.object({ nb_visits: v.number(), nb_uniq_visitors: v.optional(v.number()) }),
	/** A month without visits, including those before the site was added to matomo. */
	v.pipe(
		v.tuple([]),
		v.transform(() => {
			return { nb_visits: 0, nb_uniq_visitors: 0 };
		}),
	),
]);

const MonthKeySchema = v.pipe(v.string(), v.regex(/^\d{4}-\d{2}$/));

/** Keyed by `YYYY-MM`. */
const MonthsResponseSchema = v.record(MonthKeySchema, MonthSchema);

const ActionsMonthSchema = v.union([
	v.object({ nb_pageviews: v.optional(v.number(), 0), nb_searches: v.optional(v.number(), 0) }),
	/** A month without actions. */
	v.pipe(
		v.tuple([]),
		v.transform(() => {
			return { nb_pageviews: 0, nb_searches: 0 };
		}),
	),
]);

/** Keyed by `YYYY-MM`. */
const ActionsMonthsResponseSchema = v.record(MonthKeySchema, ActionsMonthSchema);

const EventRowSchema = v.object({
	label: v.string(),
	nb_events: v.number(),
	nb_visits: v.number(),
	/** `null` for events tracked without a value, e.g. pagination, and those of other trackers on the site. */
	max_event_value: v.nullish(v.number()),
});

/** Events by action, each with its events by name as a subtable - asked for with `expanded`. */
const EventsResponseSchema = v.array(
	v.object({ ...EventRowSchema.entries, subtable: v.optional(v.array(EventRowSchema), []) }),
);

/** Flattened page urls. Only actual pages have a `url`: not the row summing up those cut off when archiving. */
const PageUrlsResponseSchema = v.array(v.object({ nb_hits: v.number(), url: v.optional(v.string()) }));

/**
 * Calls a method of Matomo's reporting api for the site. `null` when no matomo token or site id is configured.
 *
 * Only call at request time: the token is a runtime secret, which throws when read while prerendering. It is sent in
 * the request body, never in the url, where it would end up in access logs.
 */
async function callMatomo(method: string, params: Record<string, string>): Promise<unknown> {
	const token = env.MATOMO_API_TOKEN;
	const siteId = env.NEXT_PUBLIC_APP_MATOMO_ID;

	if (token == null || siteId == null) {
		return null;
	}

	const url = new URL("./index.php", env.NEXT_PUBLIC_APP_MATOMO_BASE_URL);
	url.search = new URLSearchParams({
		module: "API",
		method,
		idSite: String(siteId),
		format: "JSON",
		...params,
	}).toString();

	const result = await request(url, {
		method: "post",
		body: new URLSearchParams({ token_auth: token }),
		responseType: "json",
	});

	const { data } = result.unwrap();

	const error = v.safeParse(ErrorResponseSchema, data);
	if (error.success) {
		throw new Error(`Matomo api error: ${error.output.message}`);
	}

	return data;
}

/**
 * Visits, unique visitors, page views and searches per month, oldest first, ending with the current month, which is
 * still in progress. `null` when no matomo token or site id is configured.
 *
 * Matomo archives the current month's reports periodically - by default at most every 15 minutes, or on its cron job's
 * schedule - so an hour's cache leaves the numbers about an hour behind at most.
 *
 * It runs at request time, outside the static shell, so its entries are kept in the platform's shared cache: an
 * instance's memory, where `"use cache"` keeps them, rarely outlives a request on Vercel.
 */
export async function getMonthlyVisits(): Promise<Array<MonthlyVisits> | null> {
	"use cache: remote";
	cacheLife("hours");

	const params = { period: "month", date: `last${String(analyticsMonths)}` };

	const [visits, actions] = await Promise.all([
		callMatomo("VisitsSummary.get", params),
		callMatomo("Actions.get", params),
	]);

	if (visits == null || actions == null) {
		return null;
	}

	const actionsByMonth = v.parse(ActionsMonthsResponseSchema, actions);
	let isSearchTracked = false;

	return Object.entries(v.parse(MonthsResponseSchema, visits))
		.toSorted(([a], [b]) => a.localeCompare(b))
		.map(([month, value]) => {
			const monthActions = actionsByMonth[month];
			const monthSearches = monthActions?.nb_searches ?? 0;
			isSearchTracked ||= monthSearches > 0;

			return {
				month,
				visits: value.nb_visits,
				uniqueVisitors: value.nb_uniq_visitors ?? null,
				pageViews: monthActions?.nb_pageviews ?? 0,
				searches: isSearchTracked ? monthSearches : null,
			};
		});
}

export interface KeywordUsage {
	keyword: string;
	searches: number;
}

export interface FilterUsage {
	/** The facet's name in the page's url, e.g. `type`. */
	filter: string;
	value: string;
	/** How often the value was selected. */
	selections: number;
}

export interface PageSearchAnalytics {
	page: SearchPage;
	searches: number;
	/** Searches which found nothing. */
	searchesWithoutResults: number;
	/** The most searched keywords, lowercased, searched in at least `minKeywordVisits` visits. */
	keywords: Array<KeywordUsage>;
	/** The filter values selected most often. */
	filters: Array<FilterUsage>;
}

/**
 * Searches and filters per list page over the last `searchAnalyticsDays` days, read from the events `SearchTracker`
 * tracks - see `getSearchCommands`. Matomo's site search reports do not tell the search page and the resource catalogue
 * apart, nor would a segment: segments select whole visits. `null` when no matomo token or site id is configured.
 *
 * A keyword counts as without results when none of its searches found anything, which is close enough: the number of
 * results only changes as resources are added or removed.
 */
export async function getSearchAnalytics(): Promise<Array<PageSearchAnalytics> | null> {
	"use cache";
	cacheLife("hours");

	const data = await callMatomo("Events.getAction", {
		period: "range",
		date: `last${String(searchAnalyticsDays)}`,
		secondaryDimension: "eventName",
		expanded: "1",
		filter_limit: "-1",
	});

	if (data == null) {
		return null;
	}

	const actions = new Map(v.parse(EventsResponseSchema, data).map((row) => [row.label, row.subtable]));

	return searchPages.map((page) => {
		const keywords = actions.get(getSearchEventAction(page, searchEventSubjects.keyword)) ?? [];

		const filters: Array<FilterUsage> = [];
		for (const [action, names] of actions) {
			const prefix = getSearchEventAction(page, "");
			const filter = action.slice(prefix.length);

			if (!action.startsWith(prefix) || filter === searchEventSubjects.keyword || filter === searchEventSubjects.page) {
				continue;
			}

			for (const row of names) {
				filters.push({ filter, value: row.label, selections: row.nb_events });
			}
		}

		return {
			page,
			searches: keywords.reduce((sum, row) => sum + row.nb_events, 0),
			searchesWithoutResults: keywords
				.filter((row) => row.max_event_value === 0)
				.reduce((sum, row) => sum + row.nb_events, 0),
			keywords: keywords
				.filter((row) => row.nb_visits >= minKeywordVisits)
				.toSorted((a, b) => b.nb_events - a.nb_events)
				.slice(0, maxRows)
				.map((row) => {
					return { keyword: row.label, searches: row.nb_events };
				}),
			filters: filters.toSorted((a, b) => b.selections - a.selections).slice(0, maxRows),
		};
	});
}

export interface PageViews {
	/** The page's path, e.g. `/news/some-news-item`. */
	pathname: string;
	pageViews: number;
}

/**
 * The most viewed pages over the last `topPagesDays` days, most viewed first: up to `maxTopPageCandidates` of them, for
 * the caller to keep those which still exist. Not-found pages are tracked with the url requested - see `trackNotFound`
 *
 * - So a broken link, or a bot probing for some other software, may well be among them. `null` when no matomo token or
 *   site id is configured.
 *
 * Page views are tracked without search params other than a campaign's, see `getPageViewUrl`: those few are summed up
 * by path.
 */
export async function getTopPages(): Promise<Array<PageViews> | null> {
	"use cache: remote";
	cacheLife("hours");

	const data = await callMatomo("Actions.getPageUrls", {
		period: "range",
		date: `last${String(topPagesDays)}`,
		flat: "1",
		filter_sort_column: "nb_hits",
		filter_sort_order: "desc",
		filter_limit: String(maxTopPageCandidates),
	});

	if (data == null) {
		return null;
	}

	const pageViews = new Map<string, number>();

	for (const row of v.parse(PageUrlsResponseSchema, data)) {
		const url = row.url != null ? URL.parse(row.url) : null;

		if (url == null) {
			continue;
		}

		const pathname = url.pathname;
		pageViews.set(pathname, (pageViews.get(pathname) ?? 0) + row.nb_hits);
	}

	return Array.from(pageViews, ([pathname, views]) => {
		return { pathname, pageViews: views };
	}).toSorted((a, b) => b.pageViews - a.pageViews);
}
