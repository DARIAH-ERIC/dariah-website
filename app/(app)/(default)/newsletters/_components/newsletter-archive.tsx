import { ExternalLinkIcon } from "lucide-react";
import { useFormatter, useExtracted as useTranslations } from "next-intl";
import { type ReactNode, useId } from "react";

import { Skeleton, SkeletonText } from "#/components/ui/skeleton.tsx";
import type { Newsletter } from "#/lib/api/schemas.ts";

const sectionClassName = "border-bs border-be border-stroke-weak bg-background-subtle px-main pbs-12 pbe-20";
const listClassName = "grid grid-cols-[repeat(auto-fill,minmax(min(18rem,100%),1fr))] gap-x-5 gap-y-3";
const itemClassName =
	"flex items-start justify-between gap-x-4 bg-background-base px-5 py-4 shadow-card-edge inline-full";

interface NewsletterArchiveProps {
	items: Array<Newsletter>;
}

/**
 * Past issues, newest first, grouped by the year they were sent in. The subject line already names the month, so an
 * issue is listed by it alone. An issue which has not been sent has no archive page yet, and is left out.
 */
export function NewsletterArchive(props: Readonly<NewsletterArchiveProps>): ReactNode {
	const { items } = props;

	const t = useTranslations();
	const format = useFormatter();

	const headingId = useId();

	const sent = items
		.filter((item): item is Newsletter & { send_time: string } => item.send_time != null)
		.toSorted((a, z) => z.send_time.localeCompare(a.send_time));

	if (sent.length === 0) {
		return null;
	}

	const years = new Map<number, typeof sent>();

	for (const item of sent) {
		const year = new Date(item.send_time).getUTCFullYear();
		years.set(year, [...(years.get(year) ?? []), item]);
	}

	return (
		<section aria-labelledby={headingId} className={sectionClassName}>
			<h2 className="text-title-1" id={headingId}>
				{t("Newsletter archive")}
			</h2>
			<div className="mbs-10 flex flex-col gap-y-12">
				{Array.from(years, ([year, issues]) => (
					<section key={year}>
						<h3 className="mbe-5 text-title-3">{year}</h3>
						<ul className={listClassName} role="list">
							{issues.map((item) => (
								<li key={item.id} className="flex">
									<a
										className={`group ${itemClassName} focus-visible-outline hover:text-text-accent`}
										href={item.archive_url}
									>
										<span className="flex flex-col gap-y-1">
											<span className="font-medium">{item.subject_line}</span>
											<time className="text-small text-text-weak" dateTime={item.send_time}>
												{format.dateTime(new Date(item.send_time), { dateStyle: "long" })}
											</time>
										</span>
										<ExternalLinkIcon aria-hidden={true} className="mbs-1 shrink-0 text-icon-accent block-4 inline-4" />
									</a>
								</li>
							))}
						</ul>
					</section>
				))}
			</div>
		</section>
	);
}

/**
 * The archive's suspense fallback: its heading, which is known up front, and one year of placeholder issues. The issues
 * come from the mailing provider through the api, which can take seconds when its cache is cold, so the rest of the
 * page renders without waiting for them.
 */
export function NewsletterArchiveSkeleton(): ReactNode {
	const t = useTranslations();

	return (
		<section className={sectionClassName}>
			<h2 className="text-title-1">{t("Newsletter archive")}</h2>
			<Skeleton className="mbs-10 flex flex-col gap-y-12" label={t("Loading newsletter archive…")}>
				<div>
					<SkeletonText className="mbe-5 text-title-3 inline-16" />
					<ul className={listClassName} role="list">
						{[0, 1, 2, 3, 4, 5].map((index) => (
							<li key={index} className="flex">
								<span className={itemClassName}>
									<span className="flex flex-col gap-y-1 inline-full">
										<SkeletonText className="font-medium" />
										<SkeletonText className="text-small inline-32" />
									</span>
								</span>
							</li>
						))}
					</ul>
				</div>
			</Skeleton>
		</section>
	);
}
