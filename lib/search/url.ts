export interface SearchUrlParams {
	host: string;
	port: number;
	protocol: "http" | "https";
}

/** The search client takes a url, while the environment configures its parts. */
export function createSearchUrl(params: SearchUrlParams): string {
	const { host, port, protocol } = params;

	return `${protocol}://${host}:${String(port)}`;
}
