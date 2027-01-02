import { describe, expect, it } from "vitest";
import { replaceStyleGuideRule } from "./replaceStyleGuideRule";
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
const rule = {
	id: "rule-a",
	styleGuideId: "guide-a",
	status: "draft" as const,
	value: { itemCode: "duration" as const, targetSeconds: 30 },
};
describe("replaceStyleGuideRule", () => {
	it("replaces an existing rule idempotently", async () => {
		const saved: unknown[] = [];
		const result = await replaceStyleGuideRule(
			{
				styleGuides: {
					findById: async () => ({
						id: "guide-a",
						tenantId: "tenant-a",
						name: "Example Guide",
						updatedAt: "2026-01-01T00:00:00Z",
					}),
					findRule: async () => rule,
					saveRule: async (value: unknown) => {
						saved.push(value);
					},
				},
				grants: { findByTenantUser: async () => actor.grants },
				tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
			},
			{
				actor,
				tenantId: "tenant-a",
				styleGuideId: "guide-a",
				ruleId: "rule-a",
				status: "confirmed",
				value: { itemCode: "duration", targetSeconds: 60 },
			},
		);
		expect(result).toEqual({
			ok: true,
			value: {
				...rule,
				status: "confirmed",
				value: { itemCode: "duration", targetSeconds: 60 },
			},
		});
		expect(saved).toHaveLength(1);
	});
	it("returns not_found for a missing rule", async () => {
		const result = await replaceStyleGuideRule(
			{
				styleGuides: {
					findById: async () => ({
						id: "guide-a",
						tenantId: "tenant-a",
						name: "Example Guide",
						updatedAt: "2026-01-01T00:00:00Z",
					}),
					findRule: async () => null,
					saveRule: async () => undefined,
				},
				grants: { findByTenantUser: async () => actor.grants },
				tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
			},
			{
				actor,
				tenantId: "tenant-a",
				styleGuideId: "guide-a",
				ruleId: "missing",
				status: "draft",
				value: { itemCode: "duration", targetSeconds: 30 },
			},
		);
		expect(result).toEqual({ ok: false, error: { reason: "not_found" } });
	});
});
