import { describe, expect, it } from "vitest";
import type { ApiClient, ApiRequest } from "../../../../api/apiClient";
import { createRole } from "./useRoles";

describe("createRole", () => {
	it("posts the trimmed name with empty permissions and organizations", async () => {
		const requests: ApiRequest[] = [];
		const client: ApiClient = {
			request: async <T>(request: ApiRequest) => {
				requests.push(request);
				return {} as T;
			},
		};
		await createRole("t1", " Editor ", client);
		expect(requests).toEqual([
			{
				method: "POST",
				path: "/api/tenants/t1/roles",
				body: { name: "Editor", permissions: [], organizationIds: [] },
			},
		]);
	});
});
