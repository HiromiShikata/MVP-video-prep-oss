import { describe, expect, it } from "vitest";
import { app } from "./index";

describe("GET /api/health", () => {
	it.each([
		{
			path: "/api/health",
			status: 200,
			body: { product: "StyleCut", status: "ok" },
		},
		{ path: "/api/missing", status: 404, body: undefined },
	])("returns $status for $path", async ({ path, status, body }) => {
		const response = await app.request(path);
		expect(response.status).toBe(status);
		if (body !== undefined) {
			expect(await response.json()).toEqual(body);
		}
	});
});
