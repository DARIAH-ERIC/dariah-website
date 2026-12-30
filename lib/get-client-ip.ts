/**
 * The address of the visitor who sent the request. The api counts the rate limits of forms against it: every request to
 * the api comes from this server, so without it, all visitors would share one limit. Vercel sets `x-real-ip`, and puts
 * the client first in `x-forwarded-for`.
 */
export function getClientIp(headers: Pick<Headers, "get">): string | null {
	const realIp = headers.get("x-real-ip")?.trim();

	if (realIp != null && realIp !== "") {
		return realIp;
	}

	const forwardedFor = headers.get("x-forwarded-for")?.split(",")[0]?.trim();

	if (forwardedFor != null && forwardedFor !== "") {
		return forwardedFor;
	}

	return null;
}
