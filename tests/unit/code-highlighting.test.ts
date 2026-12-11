import { describe, expect, test } from "bun:test";

import { highlightCode } from "#/lib/code-highlighting.ts";

function toText(lines: ReturnType<typeof highlightCode>["lines"]): string {
	return lines.map((line) => line.map((token) => token.content).join("")).join("\n");
}

describe("highlightCode", () => {
	test("splits a known language into coloured tokens, one entry per line, keeping the text", () => {
		const code = "SELECT ?s\nWHERE { ?s a <http://example.org/Thing> }";
		const highlighted = highlightCode(code, "sparql");

		expect(highlighted.lines).toHaveLength(2);
		expect(toText(highlighted.lines)).toBe(code);
		expect(highlighted.lines[0]![0]).toMatchObject({ content: "SELECT", color: "#D73A49" });
		expect(highlighted.color).toBe("#24292e");
		expect(highlighted.backgroundColor).toBe("#fff");
	});

	test("highlights bash with the shell grammar, and html with its embedded languages", () => {
		expect(highlightCode("echo hi # greet", "bash").lines[0]!.length).toBeGreaterThan(1);

		const html = highlightCode("<script>let a = 1</script>", "html");
		expect(html.lines[0]!.find((token) => token.content === "let")?.color).toBe("#D73A49");
	});

	test("shows null, xquery and unknown languages as plain text", () => {
		for (const language of [null, "xquery", "cobol", 42, "__proto__"]) {
			const highlighted = highlightCode("for $x in doc()\nreturn $x", language);

			expect(highlighted.lines).toEqual([
				[{ content: "for $x in doc()", color: undefined, isItalic: false, isBold: false, isUnderlined: false }],
				[{ content: "return $x", color: undefined, isItalic: false, isBold: false, isUnderlined: false }],
			]);
		}
	});
});
