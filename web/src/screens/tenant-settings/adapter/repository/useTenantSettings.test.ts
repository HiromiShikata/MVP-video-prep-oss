import { describe, expect, it } from "vitest";
import type { ApiClient, ApiRequest } from "../../../../api/apiClient";
import { saveTenantSettings } from "./useTenantSettings";

describe("saveTenantSettings", () => {
	it("patches the trimmed name and the retention days as a number", async () => {
		const requests: ApiRequest[] = [];
		const client: ApiClient = {
			request: async <T>(request: ApiRequest) => {
				requests.push(request);
				return {} as T;
			},
		};
		await saveTenantSettings(
			"t1",
			{ name: " Example Tenant ", sourceMediaRetentionDays: " 30 " },
			client,
		);
		expect(requests).toEqual([
			{
				method: "PATCH",
				path: "/api/tenants/t1",
				body: { name: "Example Tenant", sourceMediaRetentionDays: 30 },
			},
		]);
	});
});
