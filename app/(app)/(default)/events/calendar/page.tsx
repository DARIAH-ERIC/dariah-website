import { endOfMonth, endOfWeek, parseDate, startOfWeek } from "@internationalized/date";
import type { Metadata } from "next";
import { useFormatter, useExtracted as useTranslations } from "next-intl";
import { getExtracted as getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { type ReactNode, Suspense } from "react";

import { Main } from "#/app/(app)/(default)/_components/main.tsx";
import { EventsFilter, EventsFilterSkeleton } from "#/app/(app)/(default)/events/_components/events-filter.tsx";
import { MonthCalendar, hrefForCalendarMonth } from "#/app/(app)/(default)/events/_components/month-calendar.tsx";
import { SubscribeMenu } from "#/app/(app)/(default)/events/_components/subscribe-menu.tsx";
import { searchParams } from "#/app/(app)/(default)/events/calendar/search-params.ts";
import { searchParams as listSearchParams } from "#/app/(app)/(default)/events/search-params.ts";
import { PageHeader } from "#/components/page-header.tsx";
import { SubscribeSection } from "#/components/subscribe-section.tsx";
import { Skeleton, SkeletonText } from "#/components/ui/skeleton.tsx";
import { getEventsInRange, today } from "#/lib/data/events.ts";
import { getCalendarFeedUrl, getFeedHref } from "#/lib/data/feeds.ts";
import { createMetadata } from "#/lib/metadata.ts";
import { href, serializeHref } from "#/lib/navigation/href.ts";

interface EventsCalendarPageProps extends PageProps<"/events/calendar"> {}

/** Not indexed: the months never run out, and every event is listed on `/events` and in the sitemap as well. */
export async function generateMetadata(): Promise<Metadata> {
	const t = await getTranslations();

	return createMetadata({
		href: href({ pathname: "/events/calendar" }),
		title: t("Events calendar"),
		description: t("Conferences, workshops, webinars and training events organised by DARIAH-EU and its community."),
		noindex: true,
	});
}

/** Another view of the events list, so it has the list's title and breadcrumbs. */
export default function EventsCalendarPage(props: Readonly<EventsCalendarPageProps>): ReactNode {
	const t = useTranslations();

	return (
		<Main>
			<div className="px-main pbe-16">
				<PageHeader current={href({ pathname: "/events" })} image={null} title={t("Events")} />
				<Suspense fallback={<CalendarResultsSkeleton />}>
					<CalendarResults searchParams={props.searchParams} />
				</Suspense>
			</div>
			<SubscribeSection description={t("Add the events to your calendar, or follow them in a feed reader.")}>
				<SubscribeMenu feedUrl={getCalendarFeedUrl()} rssHref={serializeHref(getFeedHref("events"))} />
			</SubscribeSection>
		</Main>
	);
}

/** Weeks start on Monday, as in the design, whatever the locale's convention. */
const firstDayOfWeek = "mon";

async function CalendarResults(props: Pick<EventsCalendarPageProps, "searchParams">): Promise<ReactNode> {
	const query = searchParams.safeParse(await props.searchParams);

	if (!query.success) {
		notFound();
	}

	await connection();
	const now = today();

	/** The default month is resolved here, outside the cache, so the cached entry is keyed by a concrete month. */
	const month = query.output.month ?? now.slice(0, 7);
	const isCurrentMonth = month === now.slice(0, 7);

	/** The grid spans whole weeks, so it starts and ends with days of the months either side. */
	const first = parseDate(`${month}-01`);
	const gridStart = startOfWeek(first, "en", firstDayOfWeek);
	const gridEnd = endOfWeek(endOfMonth(first), "en", firstDayOfWeek);

	const events = await getEventsInRange(gridStart.toString(), gridEnd.toString());

	/** The list opens at the month's first day; at the current month, today, which is its default, without a param. */
	const listHref = href({
		pathname: "/events",
		searchParams: listSearchParams.encode({
			anchor: isCurrentMonth ? undefined : first.toString(),
			direction: "upcoming",
			page: 1,
		}),
	});

	return (
		<section>
			<EventsFilter
				action="/events/calendar"
				date={isCurrentMonth ? now : first.toString()}
				name="month"
				view="month"
				viewHrefs={{ list: listHref, month: hrefForCalendarMonth(month) }}
			/>
			<div className="xl:px-24">
				<MonthCalendar end={gridEnd} events={events} first={first} now={now} start={gridStart} />
			</div>
		</section>
	);
}

/**
 * The same layout as `CalendarResults` while the month loads: the filter, the month's title and links, and the grid.
 * The weekday names are known without the month, so the grid's header is the real one; its five weeks have a
 * placeholder for each day's number. Below `lg`, where only days with events are listed, a few placeholder days.
 */
function CalendarResultsSkeleton(): ReactNode {
	const t = useTranslations();
	const format = useFormatter();

	/** 1 January 2024 was a Monday, where the grid's weeks start. */
	const weekdays = Array.from({ length: 7 }, (_, index) =>
		format.dateTime(new Date(Date.UTC(2024, 0, 1 + index)), { weekday: "long", timeZone: "UTC" }),
	);

	return (
		<Skeleton label={t("Loading events…")}>
			<EventsFilterSkeleton />
			<div className="xl:px-24">
				<SkeletonText className="text-title-3 inline-56" />
				<div className="mbs-10 grid grid-cols-2 items-center gap-4 max-md:min-block-[2lh]">
					<SkeletonText className="font-heading font-bold inline-36 max-inline-full" />
					<SkeletonText className="justify-self-end font-heading font-bold inline-36 max-inline-full" />
				</div>
				<div className="mbs-10 lg:border lg:border-stroke-weak">
					<div aria-hidden={true} className="hidden grid-cols-7 bg-calendar-weekdays lg:grid">
						{weekdays.map((weekday) => (
							<span key={weekday} className="py-2 text-center text-badge tracking-[0.0833em] uppercase">
								{weekday}
							</span>
						))}
					</div>
					<div className="hidden grid-cols-7 lg:grid">
						{Array.from({ length: 35 }, (_, index) => (
							<div
								key={index}
								className="border-e border-be border-stroke-weak bg-background-base min-block-28 nth-[7n]:border-e-0"
							>
								<p className="bg-background-muted px-3 py-0.5 text-badge">
									<SkeletonText className="inline-5" />
								</p>
							</div>
						))}
					</div>
					<div className="flex flex-col gap-y-6 lg:hidden">
						{[0, 1, 2].map((index) => (
							<div key={index} className="bg-calendar-day">
								<p className="bg-background-muted px-3 py-1 text-small">
									<SkeletonText className="inline-48" />
								</p>
								<div className="p-3">
									<SkeletonText className="leading-body" lines={2} />
								</div>
							</div>
						))}
					</div>
				</div>
			</div>
		</Skeleton>
	);
}
