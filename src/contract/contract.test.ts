import { describe, expect, it } from "vitest";
import { app } from "../worker/index";
import { healthResponseSchema } from "./schemas";

describe("API contract", () => {
	it.each([
		{
			name: "GET /api/health returns the health response schema",
			path: "/api/health",
			expectedStatus: 200,
			schema: healthResponseSchema,
		},
	])("$name", async ({ path, expectedStatus, schema }) => {
		const response = await app.request(path);
		expect(response.status).toBe(expectedStatus);
		const body: unknown = await response.json();
		expect(schema.safeParse(body).success).toBe(true);
	});

	it("rejects a body that breaks the health response schema", () => {
		expect(
			healthResponseSchema.safeParse({ product: "Other", status: "ok" })
				.success,
		).toBe(false);
	});
});
