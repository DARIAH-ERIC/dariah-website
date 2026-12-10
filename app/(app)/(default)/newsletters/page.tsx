import type { Metadata } from "next";
import { getExtracted as getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";

import { Main } from "#/app/(app)/(default)/_components/main.tsx";
import {
	NewsletterArchive,
	NewsletterArchiveSkeleton,
} from "#/app/(app)/(default)/newsletters/_components/newsletter-archive.tsx";
import { SubscribeForm } from "#/app/(app)/(default)/newsletters/_components/subscribe-form.tsx";
import { ContentBlocks } from "#/components/content-blocks.tsx";
import { ContentLayout } from "#/components/content-layout.tsx";
import { PageHeader } from "#/components/page-header.tsx";
import { getNewsletters } from "#/lib/data/newsletters.ts";
import { getPageBySlug } from "#/lib/data/pages.ts";
import { createMetadata } from "#/lib/metadata.ts";
import { href } from "#/lib/navigation/href.ts";

interface NewslettersPageProps extends PageProps<"/newsletters"> {}

/**
 * Nothing on this page depends on the request, so it is prerendered whole, and `next build` fails if a change makes any
 * of it render per request.
 */
export const ensureStatic = "navigation";

export async function generateMetadata(): Promise<Metadata> {
	const page = await getPageBySlug("newsletters");

	if (page == null) {
		return {};
	}

	return createMetadata({
		href: href({ pathname: "/newsletters" }),
		title: page.title,
		description: page.summary,
		image: page.image,
	});
}

/**
 * A content page, with the subscription form below its content, in its column, followed by the archive of past issues
 * in a band of its own, and the privacy notice last, as the small print it is.
 */
export default async function NewslettersPage(_props: Readonly<NewslettersPageProps>): Promise<ReactNode> {
	const t = await getTranslations();

	const [page, privacyNotice] = await Promise.all([
		getPageBySlug("newsletters"),
		getPageBySlug("newsletters-privacy-notice"),
	]);

	if (page == null) {
		notFound();
	}

	return (
		<Main>
			<div className="px-main">
				<PageHeader current={href({ pathname: "/newsletters" })} image={page.image} title={page.title} />
				<ContentLayout
					related="quick-links"
					blocks={page.content}
					relatedEntities={page.relatedEntities}
					relatedResources={page.relatedResources}
					tableOfContents={page.showTableOfContents}
				>
					<section className="bg-background-callout p-8">
						<h2 className="mbe-6 text-title-3">{t("Subscribe to the newsletter")}</h2>
						<SubscribeForm />
					</section>
				</ContentLayout>
			</div>
			<Suspense fallback={<NewsletterArchiveSkeleton />}>
				<NewsletterArchiveSection />
			</Suspense>
			{privacyNotice != null ? (
				<section className="px-main pbs-16 pbe-24">
					{/** The notice's content opens with a heading of its own, so its page title only names the section. */}
					<h2 className="sr-only">{privacyNotice.title}</h2>
					<ContentBlocks blocks={privacyNotice.content} className="max-inline-measure [&_.prose]:text-caption" />
				</section>
			) : null}
		</Main>
	);
}

/** The archive, fetched on its own so the page above it does not wait for the mailing provider. */
async function NewsletterArchiveSection(): Promise<ReactNode> {
	const items = await getNewsletters();

	return <NewsletterArchive items={items} />;
}
