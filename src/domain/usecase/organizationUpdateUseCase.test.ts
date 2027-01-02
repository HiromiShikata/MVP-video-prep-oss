import { describe, expect, it } from "vitest";
import type { Organization } from "../entity/organization";
import type { PermissionActor } from "../entity/permissionDecision";
import type { OrganizationRepository } from "./adapter-interface/repository/OrganizationRepository";
import { OrganizationUpdateUseCase } from "./organizationUpdateUseCase";

const actor: PermissionActor = {
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "owner",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "owner",
			permissionCode: "user_invitation",
			operations: ["import", "suspend"],
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
	],
};
class Organizations implements OrganizationRepository {
	async findActiveMemberCountsByTenant(): Promise<never> {
		throw new Error("not used by this test");
	}
	rows: Organization[] = [
		{ id: "org-a", tenantId: "tenant-a", name: "Org A", status: "active" },
		{ id: "org-b", tenantId: "tenant-a", name: "Org B", status: "suspended" },
	];
	async findById(tenantId: string, id: string) {
		return (
			this.rows.find((row) => row.tenantId === tenantId && row.id === id) ??
			null
		);
	}
	async findByTenant(tenantId: string) {
		return this.rows.filter((row) => row.tenantId === tenantId);
	}
	async save(row: Organization) {
		this.rows = this.rows.map((item) => (item.id === row.id ? row : item));
	}
}

describe("OrganizationUpdateUseCase", () => {
	it.each([
		{
			organizationId: "missing",
			input: { name: "New" },
			reason: "organization_target_not_found",
		},
		{
			organizationId: "org-a",
			input: { status: "active" as const },
			reason: "already_active",
		},
		{
			organizationId: "org-b",
			input: { status: "suspended" as const },
			reason: "already_suspended",
		},
		{
			organizationId: "org-a",
			input: { name: "Org B" },
			reason: "name_duplicated",
		},
	])("returns $reason", async ({ organizationId, input, reason }) => {
		const result = await OrganizationUpdateUseCase({
			organizationRepository: new Organizations(),
		})({ actor, organizationId, ...input });
		expect(result).toEqual({ ok: false, error: { reason } });
	});
	it("requires the scoped import or suspend grant before updating", async () => {
		const result = await OrganizationUpdateUseCase({
			organizationRepository: new Organizations(),
		})({
			actor: { ...actor, grants: [] },
			organizationId: "org-a",
			name: "Org C",
		});
		expect(result).toEqual({ ok: false, error: { reason: "not_granted" } });
	});
});
