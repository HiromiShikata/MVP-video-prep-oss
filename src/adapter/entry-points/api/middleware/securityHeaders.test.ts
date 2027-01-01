import { describe, expect, it } from "vitest";
import { Hono } from "hono";
import { securityHeaders } from "./securityHeaders";

const app = new Hono();
app.use("*", securityHeaders);
app.get("/", (c) => c.json({ ok: true }));

describe("securityHeaders", () => {
	it.each([
		{
			header: "content-security-policy",
			value:
				"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
		},
		{ header: "x-content-type-options", value: "nosniff" },
		{ header: "referrer-policy", value: "strict-origin-when-cross-origin" },
		{ header: "strict-transport-security", value: "max-age=31536000" },
	])("sets $header on API responses", async ({ header, value }) => {
		const response = await app.request("/");
		expect(response.status).toBe(200);
		expect(response.headers.get(header)).toBe(value);
	});
});
