import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";

import { NewsCard } from "#/app/(app)/(default)/news/_components/news-list.tsx";

/**
 * Only the states that need no api image: `ApiImage` is server-only, and requests its renditions from the image proxy,
 * neither of which Storybook has.
 */
const meta = {
	component: NewsCard,
	args: {
		isLead: false,
		item: {
			id: "o1",
			type: "opportunities",
			title: "Call for contributions: DARIAH Annual Event 2027",
			summary:
				"Researchers, practitioners and infrastructure providers are invited to propose papers, posters and workshops on the theme of the annual event.",
			image: null,
			entity: { slug: "call-for-contributions-dariah-annual-event-2027" },
			publishedAt: "2026-12-01T09:00:00Z",
			duration: { start: "2026-12-01", end: "2027-02-15" },
			source: "dariah",
			website: null,
		},
	},
} satisfies Meta<typeof NewsCard>;

export default meta;

type Story = StoryObj<typeof meta>;

export const OpportunityWithoutImage: Story = {
	play: async ({ canvas, canvasElement }) => {
		await expect(
			canvas.getByRole("article", { name: "Call for contributions: DARIAH Annual Event 2027" }),
		).toBeVisible();
		await expect(canvas.getByText("Opportunity")).toBeVisible();

		/** The placeholder banner is decorative, so it has no role to query by. */
		const banner = canvasElement.querySelector("img[alt='']");
		await expect(banner).not.toBeNull();
		await expect(banner).toBeVisible();
	},
};

export const Loading: Story = {
	args: {
		item: null,
	},
	play: async ({ canvas }) => {
		await expect(canvas.queryByRole("article")).toBeNull();
		await expect(canvas.queryByRole("link")).toBeNull();
	},
};
