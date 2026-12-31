import { describe, expect, it } from "vitest";
import type { TenantUserOrganization } from "../entity/tenantUserOrganization";
import { resolveOrganizationIdsByTenantUser } from "./organizationScope";

class CountingTenantUserOrganizationRepository {
	readonly rows: readonly TenantUserOrganization[];
	findCalls = 0;

	constructor(rows: readonly TenantUserOrganization[]) {
		this.rows = rows;
	}

	async findByTenantUserIds(
		tenantUserIds: readonly string[],
	): Promise<readonly TenantUserOrganization[]> {
		this.findCalls += 1;
		return this.rows.filter((row) => tenantUserIds.includes(row.tenantUserId));
	}
}

describe("resolveOrganizationIdsByTenantUser", () => {
	it.each([
		{
			name: "returns all organizations for a user",
			requestedIds: ["tenant-user-a"],
			rows: [
				{
					id: "membership-a",
					tenantId: "tenant-a",
					tenantUserId: "tenant-user-a",
					organizationId: "organization-a",
				},
				{
					id: "membership-b",
					tenantId: "tenant-a",
					tenantUserId: "tenant-user-a",
					organizationId: "organization-b",
				},
			],
			expected: [["tenant-user-a", ["organization-a", "organization-b"]]],
		},
		{
			name: "returns an empty list for a user without organizations",
			requestedIds: ["tenant-user-a"],
			rows: [],
			expected: [["tenant-user-a", []]],
		},
		{
			name: "returns an empty list for an unknown user",
			requestedIds: ["unknown-user"],
			rows: [],
			expected: [["unknown-user", []]],
		},
	])("$name", async ({ requestedIds, rows, expected }) => {
		const repository = new CountingTenantUserOrganizationRepository(rows);
		const result = await resolveOrganizationIdsByTenantUser(
			{ tenantUserOrganizations: repository },
			{ tenantUserIds: requestedIds },
		);

		expect([...result.entries()]).toEqual(expected);
	});

	it("calls the membership repository once for many tenant users", async () => {
		const repository = new CountingTenantUserOrganizationRepository([
			{
				id: "membership-a",
				tenantId: "tenant-a",
				tenantUserId: "tenant-user-a",
				organizationId: "organization-a",
			},
			{
				id: "membership-b",
				tenantId: "tenant-a",
				tenantUserId: "tenant-user-b",
				organizationId: "organization-b",
			},
		]);

		await resolveOrganizationIdsByTenantUser(
			{ tenantUserOrganizations: repository },
			{ tenantUserIds: ["tenant-user-a", "tenant-user-b", "unknown-user"] },
		);

		expect(repository.findCalls).toBe(1);
	});
});
