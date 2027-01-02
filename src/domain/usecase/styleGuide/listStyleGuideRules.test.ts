import { describe, expect, it } from "vitest";
import { notUsedStyleGuideUploadMethods } from "../testDoubles";
import { listStyleGuideRules } from "./listStyleGuideRules";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import { InMemoryTenantUserOrganizationRepository } from "../testDoubles";

const guide = {
	id: "guide-a",
	tenantId: "tenant-a",
	name: "Example Guide",
	updatedAt: "2026-01-01T00:00:00Z" as const,
	createdByTenantUserId: "user-a",
};
const rules = [
	{
		id: "rule-a",
		styleGuideId: "guide-a",
		status: "draft" as const,
		value: { itemCode: "duration" as const, targetSeconds: 30 },
	},
];

const makeActor = (
	grant: {
		visibleScope: "tenant" | "own" | "organization";
		operations?: "view"[];
	} | null,
	overrides: Partial<PermissionActor> = {},
): PermissionActor => ({
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "user-b",
	tenantUserStatus: "active",
	grants: grant
		? [
				{
					roleKind: "custom",
					permissionCode: "style_guide",
					operations: grant.operations ?? ["view"],
					visibleScope: grant.visibleScope,
					roleOrganizationIds: ["organization-a"],
				},
			]
		: [],
	...overrides,
});

const makeRepository = (
	guideResult: typeof guide | null = guide,
): StyleGuideRepository => ({
	...notUsedStyleGuideUploadMethods,
	findById: async () => guideResult,
	findRules: async () => rules,
	save: async () => undefined,
	saveRule: async () => undefined,
	findRule: async () => null,
	findAll: async () => [],
	saveReferenceVideo: async () => undefined,
	findReferenceVideos: async () => [],
	findReferenceVideo: async () => null,
});

describe("listStyleGuideRules", () => {
	it.each([
		{
			name: "without a view grant",
			actor: makeActor(null),
			expected: { ok: false, error: { reason: "forbidden" } },
		},
		{
			name: "for a suspended user",
			actor: makeActor(
				{ visibleScope: "tenant" },
				{ tenantUserStatus: "suspended" },
			),
			expected: { ok: false, error: { reason: "forbidden" } },
		},
		{
			name: "for an own-scope member viewing another user's guide",
			actor: makeActor({ visibleScope: "own" }),
			expected: { ok: false, error: { reason: "forbidden" } },
		},
	])("returns forbidden reason $name", async ({ actor, expected }) => {
		const result = await listStyleGuideRules(
			{
				styleGuides: makeRepository(),
				grants: { findByTenantUser: async () => actor.grants },
				tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
			},
			{ actor, tenantId: "tenant-a", styleGuideId: "guide-a" },
		);
		expect(result).toEqual(expected);
	});

	it.each([
		{
			name: "when the guide is absent",
			repository: makeRepository(null),
			tenantId: "tenant-a",
		},
		{
			name: "when the guide belongs to another tenant",
			repository: makeRepository(null),
			tenantId: "tenant-b",
		},
	])("returns not found $name", async ({ repository, tenantId }) => {
		const actor = makeActor({ visibleScope: "tenant" });
		const result = await listStyleGuideRules(
			{
				styleGuides: repository,
				grants: { findByTenantUser: async () => actor.grants },
				tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
			},
			{ actor, tenantId, styleGuideId: "guide-a" },
		);
		expect(result).toEqual({ ok: false, error: { reason: "not_found" } });
	});

	it("returns rules when the item decision allows view", async () => {
		const actor = makeActor({ visibleScope: "tenant" });
		const result = await listStyleGuideRules(
			{
				styleGuides: makeRepository(),
				grants: { findByTenantUser: async () => actor.grants },
				tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
			},
			{ actor, tenantId: "tenant-a", styleGuideId: "guide-a" },
		);
		expect(result).toEqual({ ok: true, value: rules });
	});
});
