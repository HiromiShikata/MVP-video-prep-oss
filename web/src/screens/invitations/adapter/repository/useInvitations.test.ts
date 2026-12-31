import { describe, expect, it } from "vitest";
import type { ApiClient, ApiRequest } from "../../../../api/apiClient";
import { createInvitation } from "./useInvitations";

describe("createInvitation", () => {
	it("posts the trimmed email, the role and the organizations", async () => {
		const requests: ApiRequest[] = [];
		const client: ApiClient = {
			request: async <T>(request: ApiRequest) => {
				requests.push(request);
				return {} as T;
			},
		};
		await createInvitation(
			"t1",
			{ email: " a@example.com ", roleId: "r1", organizationIds: ["o1"] },
			client,
		);
		expect(requests).toEqual([
			{
				method: "POST",
				path: "/api/tenants/t1/invitations",
				body: {
					email: "a@example.com",
					roleId: "r1",
					organizationIds: ["o1"],
				},
			},
		]);
	});
});
