import { describe, expect, it } from "vitest";
import type { Organization } from "../entity/organization";
import type { PermissionActor } from "../entity/permissionDecision";
import type { OrganizationRepository } from "./adapter-interface/repository/OrganizationRepository";
import { OrganizationListUseCase } from "./organizationListUseCase";

const actor: PermissionActor = {
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "member",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "custom",
			permissionCode: "user_invitation",
			operations: ["view"],
			visibleScope: "organization",
			roleOrganizationIds: ["org-a"],
		},
	],
};
const organizations: Organization[] = [
	{ id: "org-a", tenantId: "tenant-a", name: "Org A", status: "active" },
	{ id: "org-b", tenantId: "tenant-a", name: "Org B", status: "active" },
];
class Organizations implements OrganizationRepository {
	aggregateCountCalls = 0;
	async findById(tenantId: string, id: string) {
		return (
			organizations.find(
				(organization) =>
					organization.tenantId === tenantId && organization.id === id,
			) ?? null
		);
	}
	async findByTenant(tenantId: string) {
		return organizations.filter(
			(organization) => organization.tenantId === tenantId,
		);
	}
	async findActiveMemberCountsByTenant(tenantId: string) {
		this.aggregateCountCalls += 1;
		return new Map(
			organizations
				.filter((organization) => organization.tenantId === tenantId)
				.map((organization) => [
					organization.id,
					organization.id === "org-a" ? 2 : 0,
				]),
		);
	}
	async save() {}
}

describe("OrganizationListUseCase", () => {
	it("filters organizations by the actor grant", async () => {
		const organizationsRepository = new Organizations();
		const result = await OrganizationListUseCase({
			organizationRepository: organizationsRepository,
		})({ actor });
		expect(result.ok && result.value).toEqual([
			{
				id: "org-a",
				tenantId: "tenant-a",
				name: "Org A",
				status: "active",
				memberCount: 2,
			},
		]);
		expect(organizationsRepository.aggregateCountCalls).toBe(1);
	});
	it("lists no organizations to a tenant-wide actor when the tenant has none", async () => {
		const result = await OrganizationListUseCase({
			organizationRepository: {
				findById: async () => null,
				findByTenant: async () => [],
				findActiveMemberCountsByTenant: async () => new Map(),
				save: async () => {},
			},
		})({
			actor: {
				...actor,
				grants: [
					{
						roleKind: "custom",
						permissionCode: "user_invitation",
						operations: ["view"],
						visibleScope: "tenant",
						roleOrganizationIds: [],
					},
				],
			},
		});
		expect(result).toEqual({ ok: true, value: [] });
	});
	it("denies an actor without view permission", async () => {
		const result = await OrganizationListUseCase({
			organizationRepository: new Organizations(),
		})({ actor: { ...actor, grants: [] } });
		expect(result).toEqual({ ok: false, error: { reason: "not_granted" } });
	});
});
