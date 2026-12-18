import { cacheLife } from "next/cache";

import { type HighlightedCode, highlightCode } from "#/lib/code-highlighting.ts";

/**
 * Shiki's tokenizer reads `Date.now()`, which is not allowed while prerendering outside a cache scope. The result only
 * depends on the arguments, so it can be kept for as long as possible.
 */
// oxlint-disable-next-line typescript/require-await -- "use cache" functions must be async.
export async function getHighlightedCode(code: string, language: string | null): Promise<HighlightedCode> {
	"use cache";
	cacheLife("max");

	return highlightCode(code, language);
}
