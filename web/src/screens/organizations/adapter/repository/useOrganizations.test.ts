import { describe, expect, it } from "vitest";
import type { ApiClient, ApiRequest } from "../../../../api/apiClient";
import { createOrganization, updateOrganization } from "./useOrganizations";

const recordingClient = (requests: ApiRequest[]): ApiClient => ({
	request: async <T>(request: ApiRequest) => {
		requests.push(request);
		return { organization: {} } as T;
	},
});

describe("organization requests", () => {
	it.each<{
		name: string;
		send: (client: ApiClient) => Promise<unknown>;
		expected: ApiRequest;
	}>([
		{
			name: "creating sends the name",
			send: (client) => createOrganization("t1", "Team A", client),
			expected: {
				method: "POST",
				path: "/api/tenants/t1/organizations",
				body: { name: "Team A" },
			},
		},
		{
			name: "renaming sends only the name",
			send: (client) =>
				updateOrganization("t1", "o 1", { name: "Team B" }, client),
			expected: {
				method: "PATCH",
				path: "/api/tenants/t1/organizations/o%201",
				body: { name: "Team B" },
			},
		},
		{
			name: "suspending sends only the status",
			send: (client) =>
				updateOrganization("t1", "o1", { status: "suspended" }, client),
			expected: {
				method: "PATCH",
				path: "/api/tenants/t1/organizations/o1",
				body: { status: "suspended" },
			},
		},
	])("$name", async ({ send, expected }) => {
		const requests: ApiRequest[] = [];
		await send(recordingClient(requests));
		expect(requests).toEqual([expected]);
	});
});
