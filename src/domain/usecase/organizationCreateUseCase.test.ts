import { describe, expect, it } from "vitest";
import type { Organization } from "../entity/organization";
import type { PermissionActor } from "../entity/permissionDecision";
import type { IdGenerator } from "./adapter-interface/external/IdGenerator";
import type { OrganizationRepository } from "./adapter-interface/repository/OrganizationRepository";
import { OrganizationCreateUseCase } from "./organizationCreateUseCase";

const actor: PermissionActor = {
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "owner",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "owner",
			permissionCode: "user_invitation",
			operations: ["import"],
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
	],
};
class Ids implements IdGenerator {
	generate() {
		return "org-new";
	}
}
class Organizations implements OrganizationRepository {
	async findActiveMemberCountsByTenant(): Promise<never> {
		throw new Error("not used by this test");
	}
	rows: Organization[] = [
		{ id: "org-a", tenantId: "tenant-a", name: "Org A", status: "active" },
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
		this.rows.push(row);
	}
}

describe("OrganizationCreateUseCase", () => {
	it.each([
		{ name: "", reason: "name_empty" },
		{ name: "n".repeat(101), reason: "name_too_long" },
		{ name: "Org A", reason: "name_duplicated" },
	])("rejects $reason", async ({ name, reason }) => {
		const result = await OrganizationCreateUseCase({
			organizationRepository: new Organizations(),
			idGenerator: new Ids(),
		})({ actor, name });
		expect(result).toEqual({ ok: false, error: { reason } });
	});
	it("refuses a missing import permission and creates an active organization", async () => {
		const denied = await OrganizationCreateUseCase({
			organizationRepository: new Organizations(),
			idGenerator: new Ids(),
		})({ actor: { ...actor, grants: [] }, name: "Org B" });
		expect(denied).toEqual({ ok: false, error: { reason: "not_granted" } });
		const result = await OrganizationCreateUseCase({
			organizationRepository: new Organizations(),
			idGenerator: new Ids(),
		})({ actor, name: " Org B " });
		expect(result.ok && result.value).toMatchObject({
			id: "org-new",
			tenantId: "tenant-a",
			name: "Org B",
			status: "active",
		});
	});
});
