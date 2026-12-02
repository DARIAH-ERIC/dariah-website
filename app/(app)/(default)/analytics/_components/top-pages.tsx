import type { Pathname } from "next";
import { useExtracted as useTranslations } from "next-intl";
import { getExtracted as getTranslations } from "next-intl/server";
import { type ReactNode, useId } from "react";

import { UsageTable } from "#/app/(app)/(default)/analytics/_components/usage-table.tsx";
import { Skeleton, SkeletonShape } from "#/components/ui/skeleton.tsx";
import type { PageSlug } from "#/lib/api/page-slugs.ts";
import { getTopPages, maxRows, topPagesDays } from "#/lib/data/analytics.ts";
import { getPageBySlug } from "#/lib/data/pages.ts";
import { getContentSitemapEntries } from "#/lib/data/sitemap.ts";
import { unsafeHref } from "#/lib/navigation/href.ts";

type StaticPathname = Exclude<Pathname, `${string}[${string}`>;

/** A route's title: the page's own, or the cms page it shows. */
type StaticPageTitle = { title: string } | { slug: PageSlug };

/**
 * The most viewed pages over the last `topPagesDays` days, by title. Only pages which exist are listed: the routes
 * without dynamic segments, and the pages the api's sitemap knows. Matomo also counts not-found urls, see
 * `getTopPages`, and a public page should neither list a bot's probes nor link to pages which have since been removed.
 *
 * Titles are as on the pages: those of the routes without dynamic segments are the website's - see
 * `getStaticPageTitles` - and those of content pages the api sitemap's. A page with no title is listed by its path.
 */
export async function TopPages(): Promise<ReactNode> {
	const [t, pages, entries, staticTitles] = await Promise.all([
		getTranslations(),
		getTopPages(),
		getContentSitemapEntries(),
		getStaticPageTitles(),
	]);

	if (pages == null) {
		return null;
	}

	const contentTitles = new Map(entries.map((entry) => [entry.href, entry.title]));
	const staticTitlesByPathname = new Map<string, StaticPageTitle>(Object.entries(staticTitles));

	const topPages = pages
		.filter((page) => staticTitlesByPathname.has(page.pathname) || contentTitles.has(page.pathname))
		.slice(0, maxRows);

	const rows = await Promise.all(
		topPages.map(async (page) => {
			const staticTitle = staticTitlesByPathname.get(page.pathname);
			const title =
				staticTitle == null
					? contentTitles.get(page.pathname)
					: "title" in staticTitle
						? staticTitle.title
						: (await getPageBySlug(staticTitle.slug))?.title;

			return {
				key: page.pathname,
				cells: [{ label: title ?? page.pathname, href: unsafeHref(page.pathname, false) }],
				value: page.pageViews,
			};
		}),
	);

	return (
		<TopPagesSection
			description={t(
				"The pages viewed most often over the past {days} days. Pages which no longer exist are left out.",
				{
					days: String(topPagesDays),
				},
			)}
			rows={rows}
		/>
	);
}

interface TopPagesSectionProps {
	description: string;
	rows: Parameters<typeof UsageTable>[0]["rows"];
}

function TopPagesSection(props: Readonly<TopPagesSectionProps>): ReactNode {
	const { description, rows } = props;

	const t = useTranslations();
	const id = useId();

	return (
		<section aria-labelledby={`${id}-heading`} className="flex flex-col gap-y-8">
			<h2 className="text-title-2" id={`${id}-heading`}>
				{t("Most viewed pages")}
			</h2>
			<p>{description}</p>
			<UsageTable
				caption={{ labelledBy: `${id}-heading` }}
				columns={[t("Page"), t("Page views")]}
				empty={t("No page views have been tracked yet.")}
				rows={rows}
			/>
		</section>
	);
}

/**
 * The titles of the routes without dynamic segments, as their pages have them. Exhaustive, so a new route fails type
 * checking until it has been decided on here.
 */
async function getStaticPageTitles(): Promise<Record<StaticPathname, StaticPageTitle>> {
	const t = await getTranslations();

	return {
		"/": { title: t("Home") },
		"/about/dariah-in-a-nutshell": { slug: "dariah-in-a-nutshell" },
		"/about/documents": { slug: "documents-and-policies" },
		"/about/impact-case-studies": { slug: "impact-case-studies" },
		"/about/organisation-and-governance": { slug: "organisation-and-governance" },
		"/about/strategy": { slug: "strategy" },
		"/analytics": { title: t("Analytics") },
		"/events": { title: t("Events") },
		"/events/calendar": { title: t("Events calendar") },
		"/get-involved/funding-calls": { slug: "funding-calls" },
		"/get-involved/join-dariah": { slug: "join-dariah" },
		"/get-involved/opportunities": { slug: "opportunities" },
		"/network/members-and-partners": { slug: "members-and-partners" },
		"/network/partnerships-and-collaborations": { slug: "partnerships-and-collaborations" },
		"/network/regional-hubs": { slug: "regional-hubs" },
		"/network/working-groups": { slug: "working-groups" },
		"/network/working-groups/inactive": { title: t("Past Working Groups") },
		"/news": { title: t("News") },
		"/newsletters": { slug: "newsletters" },
		"/privacy-and-legal/accessibility-declaration": { slug: "accessibility-declaration" },
		"/privacy-and-legal/legal-notice": { slug: "legal-notice" },
		"/projects": { slug: "projects" },
		"/projects/inactive": { title: t("Past Projects") },
		"/resources/dariah-campus": { slug: "dariah-campus" },
		"/resources/resource-catalogue": { slug: "resource-catalogue" },
		"/resources/ssh-open-marketplace": { slug: "ssh-open-marketplace" },
		"/resources/transformations": { slug: "transformations-a-dariah-journal" },
		"/search": { slug: "search" },
		"/spotlight": { slug: "spotlight" },
	};
}

export function TopPagesSkeleton(): ReactNode {
	const t = useTranslations();

	return (
		<Skeleton className="flex flex-col gap-y-8" label={t("Loading the most viewed pages…")}>
			<SkeletonShape className="block-12 inline-1/2" />
			<SkeletonShape className="block-64" />
		</Skeleton>
	);
}
