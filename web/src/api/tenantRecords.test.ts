import { describe, expect, it } from "vitest";
import { tenantPath } from "./tenantRecords";

describe("tenantPath", () => {
	it.each<{ name: string; segments: ReadonlyArray<string>; expected: string }>([
		{ name: "tenant root", segments: [], expected: "/api/tenants/t1" },
		{ name: "users", segments: ["users"], expected: "/api/tenants/t1/users" },
		{
			name: "a tenant user id is encoded",
			segments: ["users", "u 1/2"],
			expected: "/api/tenants/t1/users/u%201%2F2",
		},
	])("$name", ({ segments, expected }) => {
		expect(tenantPath("t1", ...segments)).toBe(expected);
	});
});
