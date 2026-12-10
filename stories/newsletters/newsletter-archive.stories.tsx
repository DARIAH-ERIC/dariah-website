import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";

import {
	NewsletterArchive,
	NewsletterArchiveSkeleton,
} from "#/app/(app)/(default)/newsletters/_components/newsletter-archive.tsx";

const meta = {
	component: NewsletterArchive,
	args: {
		items: [
			{
				id: "a1",
				subject_line: "DARIAH Newsletter – March 2026",
				send_time: "2026-03-12T09:00:00Z",
				archive_url: "https://example.org/newsletters/2026-03",
				status: "sent",
			},
			{
				id: "a2",
				subject_line: "DARIAH Newsletter – January 2026",
				send_time: "2026-01-15T09:00:00Z",
				archive_url: "https://example.org/newsletters/2026-01",
				status: "sent",
			},
			{
				id: "a3",
				subject_line: "DARIAH Newsletter – November 2025",
				send_time: "2025-11-13T09:00:00Z",
				archive_url: "https://example.org/newsletters/2025-11",
				status: "sent",
			},
			{
				id: "a4",
				subject_line: "DARIAH Newsletter – May 2026",
				send_time: null,
				archive_url: "https://example.org/newsletters/draft",
				status: "save",
			},
		],
	},
} satisfies Meta<typeof NewsletterArchive>;

export default meta;

type Story = StoryObj<typeof meta>;

export const IssuesByYear: Story = {
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("heading", { level: 2, name: "Newsletter archive" })).toBeVisible();

		const years = canvas.getAllByRole("heading", { level: 3 });
		await expect(years.map((heading) => heading.textContent)).toEqual(["2026", "2025"]);

		const issues = canvas.getAllByRole("link");
		await expect(issues).toHaveLength(3);
		await expect(issues[0]).toHaveAccessibleName(/March 2026/);
		await expect(issues[0]).toHaveAttribute("href", "https://example.org/newsletters/2026-03");
		await expect(canvas.queryByText("DARIAH Newsletter – May 2026")).toBeNull();
	},
};

export const NoSentIssues: Story = {
	args: {
		items: [
			{
				id: "d1",
				subject_line: "DARIAH Newsletter – May 2026",
				send_time: null,
				archive_url: "https://example.org/newsletters/draft",
				status: "save",
			},
		],
	},
	play: async ({ canvas }) => {
		await expect(canvas.queryByRole("heading", { name: "Newsletter archive" })).toBeNull();
	},
};

export const Loading: Story = {
	render: () => <NewsletterArchiveSkeleton />,
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("heading", { level: 2, name: "Newsletter archive" })).toBeVisible();
		await expect(canvas.getByText("Loading newsletter archive…")).toBeInTheDocument();
		await expect(canvas.queryAllByRole("link")).toHaveLength(0);
	},
};
