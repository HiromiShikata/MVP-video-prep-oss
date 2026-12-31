import { describe, expect, it, vi } from "vitest";
import { ApiError, createApiClient } from "./apiClient";

const jsonResponse = (status: number, body: unknown): Response =>
	new Response(body === undefined ? null : JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});

describe("createApiClient", () => {
	it.each<{
		name: string;
		request: Parameters<ReturnType<typeof createApiClient>["request"]>[0];
		response: Response;
		expected: unknown;
	}>([
		{
			name: "returns a list response as parsed JSON",
			request: { method: "GET", path: "/api/tenants" },
			response: jsonResponse(200, { items: [{ id: "t1" }], total: 1 }),
			expected: { items: [{ id: "t1" }], total: 1 },
		},
		{
			name: "returns undefined for a 204 response",
			request: { method: "DELETE", path: "/api/session" },
			response: new Response(null, { status: 204 }),
			expected: undefined,
		},
	])("$name", async ({ request, response, expected }) => {
		const fetchFunction = vi.fn(async () => response);
		const client = createApiClient({
			fetchFunction,
			onUnauthorized: () => {},
		});
		await expect(client.request(request)).resolves.toEqual(expected);
	});

	it("sends a JSON body with the same-origin cookie policy", async () => {
		const fetchFunction = vi.fn(async () => jsonResponse(200, {}));
		const client = createApiClient({ fetchFunction, onUnauthorized: () => {} });
		await client.request({
			method: "POST",
			path: "/api/session",
			body: { email: "user@example.com", password: "value" },
		});
		expect(fetchFunction).toHaveBeenCalledWith("/api/session", {
			method: "POST",
			credentials: "same-origin",
			headers: {
				Accept: "application/json",
				"Content-Type": "application/json",
			},
			body: JSON.stringify({ email: "user@example.com", password: "value" }),
		});
	});

	it.each<{
		name: string;
		status: number;
		payload: unknown;
		expectUnauthenticated?: boolean;
		expectedCode: string;
		expectedRows: number;
		expectedRedirect: boolean;
	}>([
		{
			name: "a 401 on a protected endpoint returns to login",
			status: 401,
			payload: { error: { code: "unauthenticated" } },
			expectedCode: "unauthenticated",
			expectedRows: 0,
			expectedRedirect: true,
		},
		{
			name: "a 401 on an authentication endpoint stays on the screen",
			status: 401,
			payload: { error: { code: "invalid_credentials" } },
			expectUnauthenticated: true,
			expectedCode: "invalid_credentials",
			expectedRows: 0,
			expectedRedirect: false,
		},
		{
			name: "CSV row errors keep the row numbers and reasons",
			status: 422,
			payload: {
				error: {
					code: "import_invalid",
					rows: [{ lineNumber: 3, reason: "email_invalid" }],
				},
			},
			expectedCode: "import_invalid",
			expectedRows: 1,
			expectedRedirect: false,
		},
		{
			name: "a body without the error shape is an unknown error",
			status: 500,
			payload: "<html>",
			expectedCode: "unknown_error",
			expectedRows: 0,
			expectedRedirect: false,
		},
	])(
		"$name",
		async ({
			status,
			payload,
			expectUnauthenticated,
			expectedCode,
			expectedRows,
			expectedRedirect,
		}) => {
			const onUnauthorized = vi.fn();
			const client = createApiClient({
				fetchFunction: async () => jsonResponse(status, payload),
				onUnauthorized,
			});
			const failure = await client
				.request({
					method: "GET",
					path: "/api/tenants",
					expectUnauthenticated,
				})
				.then(
					() => null,
					(error: unknown) => error,
				);
			expect(failure).toBeInstanceOf(ApiError);
			const apiError = failure as ApiError;
			expect(apiError.status).toBe(status);
			expect(apiError.code).toBe(expectedCode);
			expect(apiError.rows).toHaveLength(expectedRows);
			expect(onUnauthorized).toHaveBeenCalledTimes(expectedRedirect ? 1 : 0);
		},
	);

	it("maps a network failure to a network_error ApiError", async () => {
		const client = createApiClient({
			fetchFunction: async () => {
				throw new TypeError("Failed to fetch");
			},
			onUnauthorized: () => {},
		});
		await expect(
			client.request({ method: "GET", path: "/api/tenants" }),
		).rejects.toMatchObject({ status: 0, code: "network_error" });
	});
});
