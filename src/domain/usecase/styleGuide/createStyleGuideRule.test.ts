import { describe, expect, it } from "vitest";
import { createStyleGuideRule } from "./createStyleGuideRule";
import type { PermissionActor } from "../../entity/permissionDecision";
import { InMemoryTenantUserOrganizationRepository } from "../testDoubles";
const actor: PermissionActor = {
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "user-a",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "custom",
			permissionCode: "style_guide",
			operations: ["edit"],
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
	],
};
const guide = {
	id: "guide-a",
	tenantId: "tenant-a",
	name: "Example Guide",
	updatedAt: "2026-01-01T00:00:00Z",
};
describe("createStyleGuideRule", () => {
	it("creates a valid rule", async () => {
		const result = await createStyleGuideRule(
			{
				styleGuides: {
					findById: async () => guide,
					saveRule: async () => undefined,
				},
				grants: { findByTenantUser: async () => actor.grants },
				tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
			},
			{
				actor,
				tenantId: "tenant-a",
				styleGuideId: "guide-a",
				ruleId: "rule-a",
				status: "draft",
				value: { itemCode: "duration", targetSeconds: 30 },
			},
		);
		expect(result.ok && result.value).toMatchObject({
			id: "rule-a",
			status: "draft",
		});
	});
	it("rejects an invalid rule value", async () => {
		const result = await createStyleGuideRule(
			{
				styleGuides: {
					findById: async () => guide,
					saveRule: async () => undefined,
				},
				grants: { findByTenantUser: async () => actor.grants },
				tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
			},
			{
				actor,
				tenantId: "tenant-a",
				styleGuideId: "guide-a",
				ruleId: "rule-a",
				status: "draft",
				value: { itemCode: "duration", targetSeconds: 0 },
			},
		);
		expect(result).toMatchObject({
			ok: false,
			error: { reason: "invalid_input" },
		});
	});
});
