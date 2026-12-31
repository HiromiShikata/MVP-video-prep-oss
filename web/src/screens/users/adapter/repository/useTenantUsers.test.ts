import { describe, expect, it } from "vitest";
import type { ApiClient, ApiRequest } from "../../../../api/apiClient";
import { saveTenantUser, suspendTenantUser } from "./useTenantUsers";

const recordingClient = (requests: ApiRequest[]): ApiClient => ({
	request: async <T>(request: ApiRequest) => {
		requests.push(request);
		return { user: {} } as T;
	},
});

describe("saveTenantUser and suspendTenantUser", () => {
	it.each<{
		name: string;
		send: (client: ApiClient) => Promise<unknown>;
		expected: ApiRequest;
	}>([
		{
			name: "changing organizations and roles sends both id lists",
			send: (client) =>
				saveTenantUser(
					"t 1",
					"u/1",
					{ organizationIds: ["o1"], roleIds: ["r1", "r2"] },
					client,
				),
			expected: {
				method: "PATCH",
				path: "/api/tenants/t%201/users/u%2F1",
				body: { organizationIds: ["o1"], roleIds: ["r1", "r2"] },
			},
		},
		{
			name: "stopping a member sends only the suspended status",
			send: (client) => suspendTenantUser("t1", "u1", client),
			expected: {
				method: "PATCH",
				path: "/api/tenants/t1/users/u1",
				body: { status: "suspended" },
			},
		},
	])("$name", async ({ send, expected }) => {
		const requests: ApiRequest[] = [];
		await send(recordingClient(requests));
		expect(requests).toEqual([expected]);
	});
});
