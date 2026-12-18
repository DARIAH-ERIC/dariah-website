import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect } from "storybook/test";

import { RichTextContent } from "#/components/rich-text.tsx";

function paragraph(value: string) {
	return { type: "paragraph", content: [{ type: "text", text: value }] };
}

function codeBlock(language: string | null, code: string) {
	return { type: "codeBlock", attrs: { language }, content: [{ type: "text", text: code }] };
}

/**
 * A drawing as the api sends it in a diagram's `svg`: graphviz's output for `digraph { rankdir=LR; Source -> Metadata
 * -> Repository }`, sanitized, black turned into `currentColor`, no background sheet, sized in pt.
 */
const diagramSvg = `<svg width="332pt" height="44pt" viewBox="0.00 0.00 332.00 44.00" xmlns="http://www.w3.org/2000/svg"><g id="graph0" class="graph" transform="scale(1 1) rotate(0) translate(4 40)"><g id="node1" class="node"><ellipse fill="none" stroke="currentColor" cx="40" cy="-18" rx="40" ry="18"/><text text-anchor="middle" x="40" y="-13.8" font-family="Helvetica,Arial,sans-serif" font-size="14.00" fill="currentColor">Source</text></g><g id="node2" class="node"><ellipse fill="none" stroke="currentColor" cx="159" cy="-18" rx="43" ry="18"/><text text-anchor="middle" x="159" y="-13.8" font-family="Helvetica,Arial,sans-serif" font-size="14.00" fill="currentColor">Metadata</text></g><g id="edge1" class="edge"><path fill="none" stroke="currentColor" d="M80.2,-18C88.3,-18 97,-18 105.5,-18"/><polygon fill="currentColor" stroke="currentColor" points="105.3,-21.5 115.3,-18 105.3,-14.5 105.3,-21.5"/></g><g id="node3" class="node"><ellipse fill="#cce5df" stroke="#00796b" cx="279" cy="-18" rx="45" ry="18"/><text text-anchor="middle" x="279" y="-13.8" font-family="Helvetica,Arial,sans-serif" font-size="14.00" fill="currentColor">Repository</text></g><g id="edge2" class="edge"><path fill="none" stroke="currentColor" d="M202.3,-18C210.4,-18 218.9,-18 227.3,-18"/><polygon fill="currentColor" stroke="currentColor" points="227.2,-21.5 237.2,-18 227.2,-14.5 227.2,-21.5"/></g></g></svg>`;

/** What the drawing above shows, as the api derives it from the same layout. */
const diagramStructure = {
	title: null,
	isDirected: true,
	nodes: ["Source", "Metadata", "Repository"],
	edges: [
		{ from: "Source", to: "Metadata", label: null },
		{ from: "Metadata", to: "Repository", label: null },
	],
	groups: [],
};

const meta = {
	component: RichTextContent,
} satisfies Meta<typeof RichTextContent>;

export default meta;

type Story = StoryObj<typeof meta>;

export const CodeBlocks: Story = {
	args: {
		content: {
			type: "doc",
			content: [
				paragraph("List every resource with its title:"),
				codeBlock(
					"sparql",
					[
						"PREFIX dcterms: <http://purl.org/dc/terms/>",
						"",
						"SELECT ?resource ?title",
						"WHERE {",
						"  ?resource dcterms:title ?title .",
						'  FILTER (lang(?title) = "en")',
						"}",
					].join("\n"),
				),
				paragraph("The same data as Turtle:"),
				codeBlock(
					"turtle",
					[
						"@prefix dcterms: <http://purl.org/dc/terms/> .",
						"@prefix ex: <https://example.org/> .",
						"",
						'ex:resource-1 dcterms:title "Digital editions"@en .',
					].join("\n"),
				),
				codeBlock(
					"python",
					[
						"# Count the resources per language",
						"from collections import Counter",
						"",
						"def count_languages(titles: list[str]) -> Counter:",
						'    return Counter(title.split("@")[-1] for title in titles)',
					].join("\n"),
				),
			],
		},
	},
	play: async ({ canvas }) => {
		const blocks = (await canvas.findAllByRole("code")).map((code) => code.closest("pre"));
		await expect(blocks).toHaveLength(3);
		await expect(blocks[0]).toHaveAttribute("data-language", "sparql");
		await expect(blocks[0]).toHaveTextContent("SELECT ?resource ?title");
		await expect(canvas.getByText("SELECT")).toHaveStyle({ color: "rgb(215, 58, 73)" });
		await expect(canvas.getByText("# Count the resources per language")).toHaveStyle({ color: "rgb(106, 115, 125)" });
	},
};

/** No language, `xquery` (which has no grammar) and a language the site does not know all show as plain text. */
export const PlainTextCodeBlocks: Story = {
	args: {
		content: {
			type: "doc",
			content: [
				codeBlock(null, "Plain text, without a language."),
				codeBlock("xquery", "for $title in //tei:title\nreturn string($title)"),
				codeBlock("cobol", "DISPLAY 'HELLO'."),
			],
		},
	},
	play: async ({ canvas }) => {
		const xquery = (await canvas.findByText("for $title in //tei:title")).closest("code");
		await expect(xquery?.closest("pre")).toHaveAttribute("data-language", "xquery");
		await expect(xquery?.textContent).toBe("for $title in //tei:title\nreturn string($title)");
		/** One uncoloured run per line. */
		await expect(xquery?.querySelectorAll("span")).toHaveLength(2);
		await expect(xquery?.querySelector("span")?.getAttribute("style") ?? "").toBe("");
	},
};

/** A diagram, named by its alt, its caption below it, and its text version, closed, below the figure. */
export const Diagram: Story = {
	args: {
		content: {
			type: "doc",
			content: [
				paragraph("Records travel from their source to the repository:"),
				{
					type: "diagram",
					attrs: {
						syntax: "graphviz",
						source: "digraph { rankdir=LR; Source -> Metadata -> Repository }",
						alt: "A flow from Source to Metadata to Repository",
						caption: { type: "doc", content: [paragraph("How a record reaches the repository.")] },
						svg: diagramSvg,
						structure: diagramStructure,
					},
				},
			],
		},
	},
	play: async ({ canvas, userEvent }) => {
		const drawing = canvas.getByRole("img", { name: "A flow from Source to Metadata to Repository" });
		await expect(drawing.querySelector("svg")).toBeVisible();
		await expect(canvas.getByRole("figure")).toHaveTextContent("How a record reaches the repository.");
		await expect(canvas.getByText("How a record reaches the repository.").tagName).toBe("FIGCAPTION");

		/** The text version follows the figure, closed until opened. */
		const summary = canvas.getByText("Text version of the diagram");
		await expect(summary.closest("details")).not.toHaveAttribute("open");
		await userEvent.click(summary);
		await expect(summary.closest("details")).toHaveAttribute("open");
		const connections = canvas.getAllByRole("listitem").map((item) => item.textContent);
		await expect(connections).toEqual(["Source →to Metadata", "Metadata →to Repository"]);
	},
};

/**
 * A text version with everything it can hold: the graph's title, connections with the text drawn on them, a node
 * connected to nothing, and the groups drawn around nodes.
 */
export const DiagramTextVersion: Story = {
	args: {
		content: {
			type: "doc",
			content: [
				{
					type: "diagram",
					attrs: {
						syntax: "graphviz",
						source: "digraph { ... }",
						alt: "A flow from Source to Metadata to Repository",
						caption: null,
						svg: diagramSvg,
						structure: {
							title: "How records travel",
							isDirected: true,
							nodes: ["Source", "Metadata", "Repository", "Archive"],
							edges: [
								{ from: "Source", to: "Metadata", label: "harvested" },
								{ from: "Metadata", to: "Repository", label: null },
							],
							groups: [{ label: "Ingest", nodes: ["Source", "Metadata"] }],
						},
					},
				},
			],
		},
	},
	play: async ({ canvas, userEvent }) => {
		await userEvent.click(canvas.getByText("Text version of the diagram"));

		await expect(canvas.getByText("How records travel")).toBeVisible();
		const [connections, groups] = canvas.getAllByRole("list");
		await expect(connections).toHaveTextContent("Source →to Metadata: harvested");
		await expect(canvas.getByText("Not connected: Archive")).toBeVisible();
		await expect(groups).toHaveTextContent("Ingest: Source and Metadata");
	},
};

/**
 * Content saved without an alt, which the cms does not prevent on save: the caption names the drawing instead, so it is
 * still one image with a name.
 */
export const DiagramWithoutAlt: Story = {
	args: {
		content: {
			type: "doc",
			content: [
				{
					type: "diagram",
					attrs: {
						syntax: "graphviz",
						source: "digraph { rankdir=LR; Source -> Metadata -> Repository }",
						alt: null,
						caption: { type: "doc", content: [paragraph("How a record reaches the repository.")] },
						svg: diagramSvg,
					},
				},
			],
		},
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByRole("img", { name: "How a record reaches the repository." })).toBeVisible();
	},
};

/** Without an alt or a caption, the drawing is not presented as an image without a name: its own labels are read. */
export const DiagramWithoutAltOrCaption: Story = {
	args: {
		content: {
			type: "doc",
			content: [
				{
					type: "diagram",
					attrs: {
						syntax: "graphviz",
						source: "digraph { rankdir=LR; Source -> Metadata -> Repository }",
						alt: "  ",
						caption: null,
						svg: diagramSvg,
					},
				},
			],
		},
	},
	play: async ({ canvas }) => {
		await expect(canvas.queryByRole("img")).toBeNull();
		await expect(canvas.getByRole("figure")).toHaveTextContent("Repository");
	},
};

/** A source which does not draw: the api sends `svg: null`, and the diagram is left out. */
export const DiagramWithoutDrawing: Story = {
	args: {
		content: {
			type: "doc",
			content: [
				paragraph("Text before the diagram."),
				{
					type: "diagram",
					attrs: {
						syntax: "graphviz",
						source: "digraph { a -> }",
						alt: "A broken diagram",
						caption: { type: "doc", content: [paragraph("Never shown.")] },
						svg: null,
					},
				},
			],
		},
	},
	play: async ({ canvas }) => {
		await expect(canvas.getByText("Text before the diagram.")).toBeVisible();
		await expect(canvas.queryByRole("figure")).toBeNull();
		await expect(canvas.queryByText("Never shown.")).toBeNull();
	},
};
