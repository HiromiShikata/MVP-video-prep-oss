import { describe, expect, it } from "vitest";
import { Hono } from "hono";
import { failureResponse } from "./errorResponse";

describe("failureResponse", () => {
	it.each([
		{
			reason: "too_many_sign_in_attempts",
			status: 429,
			code: "too_many_sign_in_attempts",
		},
		{ reason: "invalid_credentials", status: 401, code: "invalid_credentials" },
	])(
		"answers $reason with $status and code $code",
		async ({ reason, status, code }) => {
			const app = new Hono();
			app.get("/", (c) => failureResponse(c, reason));
			const response = await app.request("/");
			expect(response.status).toBe(status);
			expect(await response.json()).toEqual({ error: { code } });
		},
	);
});
