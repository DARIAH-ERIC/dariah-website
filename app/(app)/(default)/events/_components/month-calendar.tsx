import type { CalendarDate } from "@internationalized/date";
import cn from "clsx/lite";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useFormatter, useExtracted as useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { searchParams } from "#/app/(app)/(default)/events/calendar/search-params.ts";
import { NoResults } from "#/components/no-results.tsx";
import type { EventBase } from "#/lib/api/schemas.ts";
import { type InternalHref, href } from "#/lib/navigation/href.ts";
import { Link } from "#/lib/navigation/link.tsx";

export function hrefForCalendarMonth(month: string): InternalHref {
	return href({ pathname: "/events/calendar", searchParams: searchParams.encode({ month }) });
}

function formatMonth(format: ReturnType<typeof useFormatter>, date: CalendarDate): string {
	return format.dateTime(date.toDate("UTC"), { month: "long", year: "numeric", timeZone: "UTC" });
}

interface MonthCalendarProps {
	/** The month's first day. */
	first: CalendarDate;
	/** The grid's first and last day, which fill the month's first and last week. */
	start: CalendarDate;
	end: CalendarDate;
	events: ReadonlyArray<Pick<EventBase, "duration" | "entity" | "id" | "title">>;
	/** Today, `YYYY-MM-DD`. */
	now: string;
}

/**
 * The month's title, links to the months either side, and a grid of its weeks, from `lg` up. A day with events has a
 * dark header, and lists them; a multi-day event is listed on each of its days. Today's header is marked with a dot.
 * The days of the months either side are told apart by their month in the day's number, and a header without the muted
 * background, rather than faded: their events are as real, and as much links, as the month's own.
 *
 * Narrower than that, seven columns leave no room for a title, so the grid collapses into a list of the month's days
 * which have events, each labelled with its full date. The weekday header is only drawn for the grid; screen readers
 * get the full date on every day either way.
 */
export function MonthCalendar(props: Readonly<MonthCalendarProps>): ReactNode {
	const { first, start, end, events, now } = props;

	const t = useTranslations();
	const format = useFormatter();

	const previous = first.subtract({ months: 1 });
	const next = first.add({ months: 1 });

	const days: Array<CalendarDate> = [];
	for (let day = start; day.compare(end) <= 0; day = day.add({ days: 1 })) {
		days.push(day);
	}

	const month = first.toString().slice(0, 7);

	const eventsByDay = new Map(
		days.map((day) => {
			const date = day.toString();
			return [
				date,
				events.filter(
					(event) =>
						event.duration.start.slice(0, 10) <= date &&
						(event.duration.end ?? event.duration.start).slice(0, 10) >= date,
				),
			];
		}),
	);

	const hasEventsInMonth = days.some(
		(day) => day.toString().startsWith(month) && (eventsByDay.get(day.toString())?.length ?? 0) > 0,
	);

	return (
		<div>
			<h2 className="text-title-3">{formatMonth(format, first)}</h2>
			<nav aria-label={t("Months")} className="mbs-10 grid grid-cols-2 gap-4 max-md:min-block-[2lh]">
				<Link
					className="flex items-center gap-x-3 font-heading font-bold tabular-nums underline-offset-4 focus-visible-outline hover:underline"
					href={hrefForCalendarMonth(previous.toString().slice(0, 7))}
					prefetch={true}
				>
					<ChevronLeftIcon
						aria-hidden={true}
						className="shrink-0 text-icon-accent block-4 inline-4"
						strokeWidth={2.5}
					/>
					<span className="sr-only">{t("Previous month:")} </span>
					{formatMonth(format, previous)}
				</Link>
				<Link
					className="flex items-center justify-end gap-x-3 text-end font-heading font-bold tabular-nums underline-offset-4 focus-visible-outline hover:underline"
					href={hrefForCalendarMonth(next.toString().slice(0, 7))}
					prefetch={true}
				>
					<span className="sr-only">{t("Next month:")} </span>
					{formatMonth(format, next)}
					<ChevronRightIcon
						aria-hidden={true}
						className="shrink-0 text-icon-accent block-4 inline-4"
						strokeWidth={2.5}
					/>
				</Link>
			</nav>
			{!hasEventsInMonth ? <NoResults className="mbs-10 lg:sr-only">{t("No events this month.")}</NoResults> : null}
			<div className="mbs-10 lg:border lg:border-stroke-weak">
				<div aria-hidden={true} className="hidden grid-cols-7 bg-calendar-weekdays lg:grid">
					{days.slice(0, 7).map((day) => (
						<span key={day.toString()} className="py-2 text-center text-badge tracking-[0.0833em] uppercase">
							{format.dateTime(day.toDate("UTC"), { weekday: "long", timeZone: "UTC" })}
						</span>
					))}
				</div>
				<ol className="flex flex-col gap-y-6 lg:grid lg:grid-cols-7 lg:gap-0" role="list">
					{days.map((day, index) => {
						const date = day.toString();
						const dayEvents = eventsByDay.get(date) ?? [];
						const isOutside = !date.startsWith(month);
						const isToday = date === now;
						const hasEvents = dayEvents.length > 0;

						return (
							<li
								// oxlint-disable-next-line react/no-array-index-key -- The grid slot stays in place when a day appears in two adjacent months.
								key={index}
								className={cn(
									"flex flex-col lg:border-e lg:border-be lg:border-stroke-weak lg:block-28 lg:nth-[7n]:border-e-0",
									(!hasEvents || isOutside) && "max-lg:hidden",
									hasEvents ? "bg-calendar-day" : "lg:bg-background-base",
								)}
							>
								<p
									className={cn(
										"flex shrink-0 items-center gap-x-2 px-3 py-1 text-small font-bold tabular-nums lg:py-0.5 lg:text-badge",
										hasEvents
											? "bg-calendar-day-header text-text-inverse"
											: isToday
												? "bg-calendar-today text-text-inverse"
												: isOutside
													? "text-text-weak"
													: "bg-background-muted text-text-weak",
									)}
								>
									{isToday ? (
										<span aria-hidden={true} className="rounded-full bg-current block-1.5 inline-1.5" />
									) : null}
									<time dateTime={date}>
										<span aria-hidden={true} className="max-lg:hidden">
											{isOutside
												? format.dateTime(day.toDate("UTC"), { day: "numeric", month: "short", timeZone: "UTC" })
												: day.day}
										</span>
										<span className="lg:sr-only">
											{format.dateTime(day.toDate("UTC"), {
												weekday: "long",
												day: "numeric",
												month: "long",
												timeZone: "UTC",
											})}
										</span>
									</time>
									{isToday ? <span className="sr-only">({t("today")})</span> : null}
								</p>
								{hasEvents ? (
									<ul className="flex flex-col gap-y-3 p-3 lg:overflow-y-auto lg:px-4 lg:min-block-0" role="list">
										{dayEvents.map((event) => (
											<li key={event.id} className="shrink-0 lg:text-small">
												<Link
													className="hyphens-auto text-text-accent underline-offset-4 focus-visible-outline hover:underline"
													href={href({ pathname: "/events/[slug]", params: { slug: event.entity.slug } })}
													prefetch="intent"
												>
													{event.title}
												</Link>
											</li>
										))}
									</ul>
								) : null}
							</li>
						);
					})}
				</ol>
			</div>
		</div>
	);
}
