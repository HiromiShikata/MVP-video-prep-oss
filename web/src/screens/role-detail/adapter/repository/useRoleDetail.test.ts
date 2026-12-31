import { describe, expect, it } from "vitest";
import type { ApiClient, ApiRequest } from "../../../../api/apiClient";
import { deleteRole, saveRole } from "./useRoleDetail";

const recordingClient = (requests: ApiRequest[]): ApiClient => ({
	request: async <T>(request: ApiRequest) => {
		requests.push(request);
		return {} as T;
	},
});

describe("role requests", () => {
	it("saves the trimmed name, the permissions and the organizations", async () => {
		const requests: ApiRequest[] = [];
		await saveRole(
			"t1",
			"r1",
			{
				name: " Editor ",
				permissions: [
					{
						permissionCode: "style_guide",
						operations: ["view"],
						visibleScope: "organization",
					},
				],
				organizationIds: ["o1"],
			},
			recordingClient(requests),
		);
		expect(requests).toEqual([
			{
				method: "PATCH",
				path: "/api/tenants/t1/roles/r1",
				body: {
					name: "Editor",
					permissions: [
						{
							permissionCode: "style_guide",
							operations: ["view"],
							visibleScope: "organization",
						},
					],
					organizationIds: ["o1"],
				},
			},
		]);
	});

	it("deletes the role by its path", async () => {
		const requests: ApiRequest[] = [];
		await deleteRole("t1", "r 1", recordingClient(requests));
		expect(requests).toEqual([
			{ method: "DELETE", path: "/api/tenants/t1/roles/r%201" },
		]);
	});
});
