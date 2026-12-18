import type { JSONContent } from "@tiptap/core";
import { renderToReactElement } from "@tiptap/static-renderer/pm/react";
import cn from "clsx/lite";
import { useFormatter, useExtracted as useTranslations } from "next-intl";
import { Fragment, type ReactNode, useId } from "react";

import quoteMark from "#/assets/images/quote-mark.svg";
import { ApiImage } from "#/components/api-image.tsx";
import { Image } from "#/components/image.tsx";
import { getHighlightedCode } from "#/lib/cached-code-highlighting.ts";
import { unsafeHref } from "#/lib/navigation/href.ts";
import { Link } from "#/lib/navigation/link.tsx";
import { createRichTextExtensions } from "#/lib/rich-text-extensions.ts";
import {
	type DiagramStructure,
	collectFootnotes,
	identifyHeadings,
	isEmptyRichTextDocument,
	numberFootnotes,
	parseDiagramStructure,
	parseQuoteAttribution,
} from "#/lib/rich-text.ts";

const extensions = createRichTextExtensions();

const listFormatter = new Intl.ListFormat("en", { style: "long", type: "conjunction" });

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === "object";
}

/**
 * A resolved `placeholderValue` node's `value` attribute, formatted for display. `null` for a kind the api left
 * unresolved, which falls back to the node's own label.
 */
function formatPlaceholderValue(attrs: Record<string, unknown> | null | undefined): string | null {
	const value = attrs?.value;

	if (typeof value === "number") {
		return String(value);
	}

	if (Array.isArray(value)) {
		const names = value
			.map((item) => (isRecord(item) && typeof item.name === "string" ? item.name : null))
			.filter((name): name is string => name != null);

		return listFormatter.format(names);
	}

	return null;
}

/**
 * A link, resolved to a plain `href` by the api (see `lib/rich-text-extensions.ts`). A mark with no `href` - its target
 * was deleted, unpublished, or never resolved - degrades to plain text rather than a link to nowhere.
 */
function renderLinkMark(
	props: Readonly<{
		mark: { attrs?: Record<string, unknown> | null };
		children?: ReactNode | Array<ReactNode>;
	}>,
): ReactNode {
	const href = props.mark.attrs?.href;

	if (typeof href !== "string" || href === "") {
		return props.children ?? null;
	}

	return <a href={href}>{props.children}</a>;
}

const markMapping = { link: renderLinkMark };

/**
 * Renders a nested `{ doc > paragraph }` richtext value (a footnote's note, a table's caption, a content block's
 * caption) as part of the surrounding line rather than as its own paragraph block.
 *
 * Takes the same node mappings as a `rich_text` block: a caption can carry footnote markers and placeholder values too,
 * and the custom nodes declare no `renderHTML` to fall back on.
 */
function renderInlineRichText(content: unknown): ReactNode {
	if (isEmptyRichTextDocument(content as JSONContent | null | undefined)) {
		return null;
	}

	return renderToReactElement({
		content: content as JSONContent,
		extensions,
		options: {
			markMapping,
			nodeMapping: {
				// oxlint-disable-next-line typescript/no-use-before-define -- Only read at render time, after the module has loaded.
				...nodeMapping,
				paragraph: (paragraphProps: Readonly<{ children?: ReactNode | Array<ReactNode> }>) =>
					paragraphProps.children ?? null,
			},
		},
	});
}

/**
 * The marker, as a link to its note at the end of the document. `number` is attached by {@link numberFootnotes} before
 * rendering; a marker somehow without one (should not happen once numbered) renders nothing rather than an unanchored
 * mark.
 *
 * `fn`/`fnref` and the `doc-noteref`/`doc-backlink` roles are Pandoc's convention for footnotes, which most
 * markdown-to-html pipelines emit.
 *
 * The link sits inside the `sup`, not around it: an underline drawn at the line's baseline under a raised number reads
 * as a stray underscore. The number is underlined only on hover.
 */
function FootnoteNode(props: Readonly<{ node: { attrs?: Record<string, unknown> | null } }>): ReactNode {
	const number = props.node.attrs?.number;

	const t = useTranslations();

	if (typeof number !== "number") {
		return null;
	}

	return (
		<sup>
			<a
				aria-label={t("Footnote {number}", { number: String(number) })}
				className="no-underline hover:underline"
				href={`#fn${String(number)}`}
				id={`fnref${String(number)}`}
				role="doc-noteref"
			>
				{number}
			</a>
		</sup>
	);
}

function renderPlaceholderValueNode(props: Readonly<{ node: { attrs?: Record<string, unknown> | null } }>): ReactNode {
	const attrs = props.node.attrs ?? null;
	const resolved = formatPlaceholderValue(attrs);

	if (resolved != null) {
		return resolved;
	}

	const label = attrs?.label;
	const kind = attrs?.kind;

	return typeof label === "string" ? label : typeof kind === "string" ? kind : null;
}

/**
 * A heading, carrying the anchor {@link identifyHeadings} derived from its text, so a table of contents (and anyone
 * sharing a link to a section) can address it. The stock `renderHTML` would emit a bare `h2`/`h3`/`h4` - the id lives
 * in an attribute the schema does not serialize, the same way a table's caption does.
 *
 * The level is clamped to the range the schema allows (see `lib/rich-text-extensions.ts`), so content authored against
 * an older schema cannot produce an `h1` competing with the page's own, or an `h7`.
 */
function renderHeadingNode(
	props: Readonly<{
		node: { attrs?: Record<string, unknown> | null };
		children?: ReactNode | Array<ReactNode>;
	}>,
): ReactNode {
	const attrs = props.node.attrs ?? null;
	const level = typeof attrs?.level === "number" ? Math.min(Math.max(attrs.level, 2), 4) : 2;
	const id = typeof attrs?.id === "string" && attrs.id !== "" ? attrs.id : undefined;

	const Element = `h${String(level)}` as "h2" | "h3" | "h4";

	return <Element id={id}>{props.children}</Element>;
}

/**
 * Lead-in text, the introduction a content page or detail page opens with, set in the design's `lead-in` style. The cms
 * renders it with the typography plugin's `lead` class, whose smaller, weaker text is not the design's.
 */
function renderLeadInNode(props: Readonly<{ children?: ReactNode | Array<ReactNode> }>): ReactNode {
	return <p className="lead-in">{props.children}</p>;
}

/**
 * A call-to-action link, set as one of the site's buttons. `not-prose` keeps the typography plugin's link styles (and
 * the `prose-a:` ones on the wrapper) off it. The cms offers `primary`, `secondary` and `outline`; the design has a
 * filled and an outlined button, so anything but `primary` takes the outlined one.
 */
function renderButtonLinkNode(props: Readonly<{ node: { attrs?: Record<string, unknown> | null } }>): ReactNode {
	const attrs = props.node.attrs ?? null;
	const href = attrs?.href;
	const label = attrs?.label;

	if (typeof href !== "string" || href === "" || typeof label !== "string" || label === "") {
		return null;
	}

	const isPrimary = (attrs?.variant ?? "primary") === "primary";

	return (
		<a
			className={cn(
				"not-prose inline-flex items-center justify-center border-2 border-stroke-accent px-6 py-3 font-heading font-bold focus-visible-outline min-block-15",
				isPrimary
					? "bg-background-accent-strong text-text-inverse hover:bg-background-base hover:text-text-accent"
					: "bg-background-base text-text-accent hover:bg-background-accent-strong hover:text-text-inverse",
			)}
			href={href}
		>
			<span className="[text-box:trim-both_cap_alphabetic]">{label}</span>
		</a>
	);
}

/**
 * A table, with its caption rendered from the `caption` attribute {@link createRichTextExtensions} declares - the node's
 * default `renderHTML` would only be able to flatten it to text, since a dom output spec has nowhere to put richtext
 * json.
 */
function renderTableNode(
	props: Readonly<{
		node: { attrs?: Record<string, unknown> | null };
		children?: ReactNode | Array<ReactNode>;
	}>,
): ReactNode {
	const renderedCaption = renderInlineRichText(props.node.attrs?.caption);

	return (
		<table>
			{renderedCaption != null ? <caption>{renderedCaption}</caption> : null}
			<tbody>{props.children}</tbody>
		</table>
	);
}

/**
 * Splits a quote's byline into its speaker and their role, at the first comma: the content writes one as "Name, Role,
 * Institution". A byline without a comma is all name.
 */
function parseByline(text: string): { name: string; role: string | null } {
	const index = text.indexOf(",");

	if (index === -1) {
		return { name: text.trim(), role: null };
	}

	return { name: text.slice(0, index).trim(), role: text.slice(index + 1).trim() || null };
}

/**
 * Whether a quote's text opens with quote marks typed into the content itself, which the typography plugin's would
 * double.
 */
function isQuotedText(firstChild: { textContent: string } | null): boolean {
	return /^["“„«‘'‚‹]/u.test(firstChild?.textContent.trimStart() ?? "");
}

/**
 * A quote, on a tinted panel with a large quote mark drawn behind it, with its byline, if any, set apart below it as
 * the speaker's name in bold and who they are below that.
 *
 * The quote's paragraphs keep the typography plugin's curly quotes, which the byline, not being a paragraph, does not
 * get - unless the content already opens with a quote mark of its own, in which case the plugin's are dropped. The
 * plugin's italics, border and colour are reset, and so are italics authored on the quote itself, which the design sets
 * upright.
 */
function QuotePanel(
	props: Readonly<{
		byline: ReactNode;
		children?: ReactNode;
		isQuoted: boolean;
	}>,
): ReactNode {
	const { byline, children, isQuoted } = props;

	return (
		<blockquote
			className={cn(
				"relative isolate overflow-clip border-0 bg-gradient-accent-subtle px-10 py-8 font-regular text-inherit not-italic shadow-light [&_em]:not-italic",
				isQuoted && "[quotes:none]",
			)}
		>
			<Image
				alt=""
				className="pointer-events-none absolute inset-s-[46%] inset-be-10 -z-10 m-0 inline-[223px]"
				src={quoteMark}
			/>
			<div className="text-body leading-reading [&>p]:m-0 [&>p+p]:mbs-4">{children}</div>
			{byline != null ? <footer className="mbs-10 text-caption">{byline}</footer> : null}
		</blockquote>
	);
}

/**
 * A quote without structured attribution. Quotes from before the cms had one (see {@link QuoteBlockNode}) carry their
 * source as prose, by convention the last paragraph of a quote with more than one: it is read back out as the byline.
 * Its marks (the content often bolds it) are dropped, since the byline has its own weights.
 */
function renderBlockquoteNode(
	props: Readonly<{
		node: {
			childCount: number;
			firstChild: { textContent: string } | null;
			lastChild: { textContent: string } | null;
		};
		children?: ReactNode | Array<ReactNode>;
	}>,
): ReactNode {
	const { node, children } = props;

	const paragraphs = Array.isArray(children) ? children : [children];
	const bylineText = node.childCount > 1 ? (node.lastChild?.textContent.trim() ?? "") : "";
	const byline = bylineText !== "" ? parseByline(bylineText) : null;

	return (
		<QuotePanel
			byline={
				byline != null ? (
					<Fragment>
						<cite className="block font-bold not-italic">{byline.name}</cite>
						{byline.role != null ? <span className="block">{byline.role}</span> : null}
					</Fragment>
				) : null
			}
			isQuoted={isQuotedText(node.firstChild)}
		>
			{byline != null ? paragraphs.slice(0, -1) : paragraphs}
		</QuotePanel>
	);
}

/**
 * A quote with structured attribution: its authors, in the editor's order, and a description of who they are (see
 * `parseQuoteAttribution` in `lib/rich-text.ts`). Set like {@link renderBlockquoteNode}'s, with the byline read from the
 * node's attributes instead of its last paragraph.
 *
 * Names are listed in the page's locale, each person in the knowledge base linked to their page while they have one.
 * Their portraits sit before the byline as an overlapping stack, each ringed to set it off from the one below, so
 * several still leave the names room on a phone. They are decorative, since every name is written out next to them. The
 * description may hold links, so it goes through the same renderer as a caption. A quote with neither authors nor a
 * description has no byline.
 */
function QuoteBlockNode(
	props: Readonly<{
		node: {
			attrs?: Record<string, unknown> | null;
			firstChild: { textContent: string } | null;
		};
		children?: ReactNode | Array<ReactNode>;
	}>,
): ReactNode {
	const { node, children } = props;

	const format = useFormatter();

	const { authors, description } = parseQuoteAttribution(node.attrs);
	const portraits = authors.flatMap((author) => (author.image != null ? [author.image] : []));
	const renderedDescription = description != null ? renderInlineRichText(description) : null;

	const byline =
		authors.length > 0 || renderedDescription != null ? (
			<div className="flex items-center gap-x-4">
				{portraits.length > 0 ? (
					<div className="not-prose flex shrink-0 [&>*+*]:-ms-3">
						{portraits.map((image, index) => (
							<ApiImage
								alt=""
								className="rounded-full object-cover ring-2 ring-background-base block-12 inline-12"
								coverAspectRatio={1}
								height={48}
								image={image}
								// oxlint-disable-next-line react/no-array-index-key -- Authors carry no id of their own, and a typed-in name may repeat.
								key={index}
								sizes="3rem"
								width={48}
							/>
						))}
					</div>
				) : null}
				<div className="min-inline-0">
					{authors.length > 0 ? (
						<cite className="block font-bold not-italic [&_a]:font-bold">
							{format.list(
								authors.map((author, index) =>
									author.href != null ? (
										// oxlint-disable-next-line react/no-array-index-key -- See above.
										<Link href={unsafeHref(author.href, false)} key={index}>
											{author.name}
										</Link>
									) : (
										// oxlint-disable-next-line react/no-array-index-key -- See above.
										<Fragment key={index}>{author.name}</Fragment>
									),
								),
							)}
						</cite>
					) : null}
					{renderedDescription != null ? <span className="block">{renderedDescription}</span> : null}
				</div>
			</div>
		) : null;

	return (
		<QuotePanel byline={byline} isQuoted={isQuotedText(node.firstChild)}>
			{children}
		</QuotePanel>
	);
}

/**
 * A code block, highlighted on the server in the theme the cms's editor uses (see `lib/code-highlighting.ts`), each
 * token coloured inline. A language the site has no grammar for shows as plain text.
 *
 * Keeps the typography plugin's spacing, padding, rounding and scrolling for a `pre`, but not its dark background and
 * light text, which the theme's inline colours override; a hairline sets the white panel off from the page. Set in the
 * site's code font, which the browser's monospace default for `pre` would not be.
 */
async function CodeBlock(props: Readonly<{ code: string; language: string | null }>): Promise<ReactNode> {
	const { code, language } = props;

	const highlighted = await getHighlightedCode(code, language);

	return (
		<pre
			className="border border-stroke-weak font-code"
			data-language={language ?? undefined}
			style={{ backgroundColor: highlighted.backgroundColor, color: highlighted.color }}
		>
			<code>
				{highlighted.lines.map((line, lineIndex) => (
					// oxlint-disable-next-line react/no-array-index-key -- Lines carry no id of their own; the list is server-rendered and never reordered.
					<Fragment key={lineIndex}>
						{lineIndex > 0 ? "\n" : null}
						{line.map((token, tokenIndex) => (
							<span
								// oxlint-disable-next-line react/no-array-index-key -- See above.
								key={tokenIndex}
								style={{
									color: token.color,
									fontStyle: token.isItalic ? "italic" : undefined,
									fontWeight: token.isBold ? "bold" : undefined,
									textDecoration: token.isUnderlined ? "underline" : undefined,
								}}
							>
								{token.content}
							</span>
						))}
					</Fragment>
				))}
			</code>
		</pre>
	);
}

function renderCodeBlockNode(
	props: Readonly<{ node: { attrs?: Record<string, unknown> | null; textContent: string } }>,
): ReactNode {
	const language = props.node.attrs?.language;

	return <CodeBlock code={props.node.textContent} language={typeof language === "string" ? language : null} />;
}

/**
 * A diagram, as the drawing the api made of its source: sanitized svg markup, inserted as it is. The drawing has no
 * background and draws in `currentColor`, so it takes the body text's colour; it keeps its own size, in pt, unless the
 * column is narrower, and is centred when it is not.
 *
 * The drawing is named by the node's `alt` as one image: the alt describes what it shows, and the caption, if any, adds
 * context without repeating it. The `figure` itself does not take `role="img"`, which would hide the caption from
 * assistive technology, and the caption is not referenced as a description either, since the screen readers which read
 * a caption would then read it twice. A caption is set like any caption inside prose.
 *
 * The cms requires an alt before a diagram is applied, but does not enforce it on save, so content without one can
 * still arrive. An image must have a name, so the caption names the drawing then; without a caption either, the drawing
 * is not presented as one image, which leaves the labels drawn inside it to be read.
 *
 * The alt can only summarise a diagram. What it shows in full - its connections, and how its nodes are grouped -
 * follows as text, in a disclosure below the figure (see {@link DiagramTextVersion}), for anyone who cannot see the
 * drawing or would rather read it. Below the figure rather than inside it, so the caption stays right under the
 * drawing.
 *
 * A source which does not draw (`svg` is `null`) renders nothing: the source itself would mean nothing to a reader.
 */
function DiagramNode(props: Readonly<{ node: { attrs?: Record<string, unknown> | null } }>): ReactNode {
	const attrs = props.node.attrs ?? null;
	const svg = attrs?.svg;

	const captionId = useId();

	if (typeof svg !== "string" || svg === "") {
		return null;
	}

	const alt = typeof attrs?.alt === "string" ? attrs.alt.trim() : "";
	const renderedCaption = renderInlineRichText(attrs?.caption);
	const structure = parseDiagramStructure(attrs?.structure);

	const imageProps =
		alt !== ""
			? ({ "aria-label": alt, role: "img" } as const)
			: renderedCaption != null
				? ({ "aria-labelledby": captionId, role: "img" } as const)
				: null;

	return (
		<Fragment>
			<figure className={cn(structure != null && "mbe-0")}>
				<div
					{...imageProps}
					className="flex justify-center [&>svg]:block-auto [&>svg]:max-inline-full"
					// Sanitized by the api, which allows only the elements graphviz draws with, and no scripts, links or styles.
					dangerouslySetInnerHTML={{ __html: svg }}
				/>
				{renderedCaption != null ? <figcaption id={captionId}>{renderedCaption}</figcaption> : null}
			</figure>
			{structure != null ? <DiagramTextVersion structure={structure} /> : null}
		</Fragment>
	);
}

/**
 * A diagram's text version: the graph's title, its connections as a list - "a to b", or "a and b" where they have no
 * direction, with the text drawn on a connection after it - the nodes connected to nothing, and the groups drawn around
 * nodes. The arrow between two nodes is only drawn; a screen reader reads the word instead.
 *
 * Closed until opened, in caption-sized type, so it does not compete with the text around the diagram.
 */
function DiagramTextVersion(props: Readonly<{ structure: DiagramStructure }>): ReactNode {
	const { structure } = props;

	const t = useTranslations();

	const connected = new Set(structure.edges.flatMap((edge) => [edge.from, edge.to]));
	const unconnected = structure.nodes.filter((node) => !connected.has(node));

	return (
		<details className="mbs-3 text-caption text-text-weak [&_li]:my-1 [&_p]:my-2 [&_ul]:my-2">
			<summary className="cursor-pointer font-medium focus-visible-outline hover:text-text-strong">
				{t("Text version of the diagram")}
			</summary>
			{structure.title != null ? <p>{structure.title}</p> : null}
			{structure.edges.length > 0 ? (
				<ul>
					{structure.edges.map((edge, index) => (
						// oxlint-disable-next-line react/no-array-index-key -- Connections carry no id of their own, and may repeat.
						<li key={index}>
							{edge.from} <span aria-hidden={true}>{structure.isDirected ? "→" : "–"}</span>
							<span className="sr-only">{structure.isDirected ? t("to") : t("and")}</span> {edge.to}
							{edge.label != null ? `: ${edge.label}` : null}
						</li>
					))}
				</ul>
			) : null}
			{unconnected.length > 0 ? (
				<p>{t("Not connected: {nodes}", { nodes: listFormatter.format(unconnected) })}</p>
			) : null}
			{structure.groups.length > 0 ? (
				<ul>
					{structure.groups.map((group, index) => (
						// oxlint-disable-next-line react/no-array-index-key -- Groups carry no id of their own, and may repeat.
						<li key={index}>
							{group.label != null ? `${group.label}: ` : `${t("Group")}: `}
							{listFormatter.format(group.nodes)}
						</li>
					))}
				</ul>
			) : null}
		</details>
	);
}

const nodeMapping = {
	blockquote: renderBlockquoteNode,
	codeBlock: renderCodeBlockNode,
	diagram: DiagramNode,
	quoteBlock: QuoteBlockNode,
	buttonLink: renderButtonLinkNode,
	footnote: FootnoteNode,
	heading: renderHeadingNode,
	leadIn: renderLeadInNode,
	placeholderValue: renderPlaceholderValueNode,
	table: renderTableNode,
};

interface InlineRichTextProps {
	/** Tiptap json for a nested `{ doc > paragraph }` value, e.g. a content block's `caption`. */
	content: unknown;
}

/**
 * A nested richtext value rendered inline, without a paragraph wrapper - for a caller which supplies the surrounding
 * element itself, like the `figcaption` of a content block (`components/content-blocks.tsx`).
 */
export function InlineRichText(props: Readonly<InlineRichTextProps>): ReactNode {
	return renderInlineRichText(props.content);
}

interface FootnotesProps {
	notes: Array<JSONContent | null>;
}

/**
 * The footnotes an item's `rich_text` content carries, in the reading order their markers appear. Exported for
 * `components/content-blocks.tsx`, which lists the notes of every `rich_text` block in an item's content once, at the
 * end, rather than once per block.
 *
 * Set apart from the text above by a rule, in caption-sized type, and numbered like the markers in the text. Notes are
 * rendered outside the typography plugin's `prose` scope, so their links take the accent colour and focus outline here.
 * Notes often cite a long url, which may break anywhere rather than overflow the column; the back link stays on the
 * line of the note's last word. The section's heading is for a screen reader only, as a landmark in the page's outline:
 * the rule already sets the notes apart visually.
 */
export function Footnotes(props: Readonly<FootnotesProps>): ReactNode {
	const t = useTranslations();

	const headingId = useId();

	return (
		<section
			aria-labelledby={headingId}
			className="clear-both mbs-14 border-bs border-stroke-weak pbs-8 text-caption"
			role="doc-endnotes"
		>
			<h2 className="sr-only" id={headingId}>
				{t("Footnotes")}
			</h2>
			<ol className="flex list-decimal flex-col gap-3 ps-6 marker:text-text-weak marker:tabular-nums [&_a]:font-medium [&_a]:text-text-accent [&_a]:focus-visible-outline">
				{props.notes.map((note, index) => {
					const number = index + 1;

					return (
						<li
							className="ps-1 wrap-anywhere [&_a:not([role=doc-backlink])]:underline"
							id={`fn${String(number)}`}
							// oxlint-disable-next-line react/no-array-index-key -- Footnotes carry no id of their own; the list is server-rendered and never reordered.
							key={index}
						>
							{renderInlineRichText(note)}
							{"\u00A0"}
							<a
								aria-label={t("Back to footnote {number} in the text", { number: String(number) })}
								href={`#fnref${String(number)}`}
								role="doc-backlink"
							>
								{"↩"}
							</a>
						</li>
					);
				})}
			</ol>
		</section>
	);
}

interface RichTextContentProps {
	/**
	 * Tiptap json for one `rich_text` block. Footnote markers must already carry their `number` attr (see
	 * {@link numberFootnotes}) - this renders the tree only, with no footnotes section of its own, for a caller that
	 * lists notes once across several blocks (`components/content-blocks.tsx`). {@link RichText} is the standalone
	 * version that numbers and lists its own.
	 */
	content: unknown;
	className?: string;
}

export function RichTextContent(props: Readonly<RichTextContentProps>): ReactNode {
	const { content, className } = props;

	if (isEmptyRichTextDocument(content as JSONContent | null | undefined)) {
		return null;
	}

	return (
		/**
		 * `prose-lg` for the design's 18px body text, where plain `prose` would set 16px, at the reading line height.
		 * `max-inline-none` drops the plugin's own 65ch cap: the column the content is rendered into sets the measure (see
		 * `max-inline-measure`), so text and the blocks between it share one width. Headings take the design's title styles
		 * rather than the plugin's scale: 56px above a section, and above a subsection at least the space between
		 * paragraphs - the design's 16px would rely on collapsing into the margin of whatever precedes it, which a block
		 * with none, or in a formatting context of its own, does not provide. On a phone each heading is a step smaller,
		 * 24px and 20px: next to the page's title, 32px there and light, a bold 28px section heading reads as the stronger
		 * one. Links take the accent colour and the site's focus outline. Lists are tight or loose as in markdown (see
		 * `prose-tight-lists`). A heading 4 directly after another one keeps its space above it (see
		 * `prose-heading-runs`).
		 */
		<div
			className={cn(
				"prose-tight-lists prose-heading-runs prose prose-lg leading-reading max-inline-none prose-h2:mbs-14 prose-h2:text-title-2 max-sm:prose-h2:text-title-3 max-sm:prose-h3:text-title-5 prose-h3:mbs-6 prose-h3:text-title-3 prose-a:font-medium prose-a:text-text-accent prose-a:focus-visible-outline prose-a:hover:decoration-2",
				className,
			)}
		>
			{renderToReactElement({
				content: content as JSONContent,
				extensions,
				options: { markMapping, nodeMapping },
			})}
		</div>
	);
}

interface RichTextProps {
	/** Tiptap json, as sent by the api for a `rich_text` content block's `content` field. */
	content: unknown;
	className?: string;
}

/**
 * Renders a standalone tiptap document: numbers its own footnote markers and lists their notes at the end. An item
 * whose content is split across several `rich_text` blocks (interleaved with images, a callout, ...) needs to number
 * and list footnotes across all of them together instead, per the api's documented contract (see the `content` doc
 * comments in `lib/api/schemas.ts`) - `components/content-blocks.tsx` does that, using {@link RichTextContent} and
 * {@link Footnotes} directly.
 */
export function RichText(props: Readonly<RichTextProps>): ReactNode {
	const { content, className } = props;
	const numbered = numberFootnotes(identifyHeadings(content));
	const footnotes = collectFootnotes(numbered);

	return (
		<Fragment>
			<RichTextContent className={className} content={numbered} />
			{footnotes.length > 0 ? <Footnotes notes={footnotes} /> : null}
		</Fragment>
	);
}
