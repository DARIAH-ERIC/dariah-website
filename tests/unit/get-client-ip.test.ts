import { describe, expect, test } from "bun:test";

import { getClientIp } from "#/lib/get-client-ip.ts";

describe("getClientIp", () => {
	test("prefers the address set by the host", () => {
		const headers = new Headers({ "x-forwarded-for": "203.0.113.2", "x-real-ip": "203.0.113.1" });

		expect(getClientIp(headers)).toBe("203.0.113.1");
	});

	test("falls back to the first forwarded address", () => {
		const headers = new Headers({ "x-forwarded-for": "203.0.113.2, 198.51.100.1", "x-real-ip": "" });

		expect(getClientIp(headers)).toBe("203.0.113.2");
	});

	test("returns null without an address", () => {
		expect(getClientIp(new Headers())).toBeNull();
		expect(getClientIp(new Headers({ "x-forwarded-for": "" }))).toBeNull();
	});
});
