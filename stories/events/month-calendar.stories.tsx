import { parseDate } from "@internationalized/date";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";

import { MonthCalendar } from "#/app/(app)/(default)/events/_components/month-calendar.tsx";

const meta = {
	component: MonthCalendar,
	args: {
		first: parseDate("2026-06-01"),
		start: parseDate("2026-06-01"),
		end: parseDate("2026-07-05"),
		now: "2026-06-18",
		events: [],
	},
} satisfies Meta<typeof MonthCalendar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const EmptyMonth: Story = {
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("heading", { name: "June 2026" })).toBeVisible();
		await expect(canvas.getByRole("link", { name: "Previous month: May 2026" })).toHaveAttribute(
			"href",
			"/events/calendar?month=2026-05",
		);
		await expect(canvas.getByRole("link", { name: "Next month: July 2026" })).toHaveAttribute(
			"href",
			"/events/calendar?month=2026-07",
		);
	},
};

export const BusyDay: Story = {
	args: {
		events: [
			{
				id: "1",
				title: "Digital Humanities Summer School",
				entity: { slug: "digital-humanities-summer-school" },
				duration: { start: "2026-06-18T09:00:00Z", end: "2026-06-19T17:00:00Z" },
			},
			{
				id: "2",
				title: "Workshop on Linked Open Data for Cultural Heritage Collections",
				entity: { slug: "linked-open-data-workshop" },
				duration: { start: "2026-06-18T13:00:00Z" },
			},
			{
				id: "3",
				title: "Research Infrastructure Community Call",
				entity: { slug: "research-infrastructure-community-call" },
				duration: { start: "2026-06-18T16:00:00Z" },
			},
		],
	},
	play: async ({ canvas, userEvent }) => {
		const nextMonth = canvas.getByRole("link", { name: "Next month: July 2026" });
		nextMonth.focus();
		await userEvent.tab();
		await expect(canvas.getAllByRole("link", { name: "Digital Humanities Summer School" })[0]).toHaveFocus();
		await userEvent.tab();
		await expect(canvas.getByRole("link", { name: /Workshop on Linked Open Data/ })).toHaveFocus();
		await userEvent.tab();
		await expect(canvas.getByRole("link", { name: "Research Infrastructure Community Call" })).toHaveFocus();
	},
};
