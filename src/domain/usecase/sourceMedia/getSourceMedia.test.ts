import { describe, expect, it } from "vitest";
import { getSourceMedia } from "./getSourceMedia";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import { InMemoryTenantUserOrganizationRepository } from "../testDoubles";
const actor: PermissionActor = {
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "user-a",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "custom",
			permissionCode: "media",
			operations: ["view"],
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
	],
};
describe("getSourceMedia", () => {
	it("returns not_found for another tenant", async () => {
		const result = await getSourceMedia(
			{
				sourceMedia: {
					findById: async () => null,
					findExpired: async () => [],
					save: async () => undefined,
					delete: async () => undefined,
					findAll: async () => [],
					findUploadSession: async () => null,
					saveUploadSession: async () => undefined,
					deleteUploadSession: async () => undefined,
				} satisfies SourceMediaRepository,
				grants: { findByTenantUser: async () => actor.grants },
				tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
			},
			{ actor, tenantId: "tenant-a", sourceMediaId: "media-b" },
		);
		expect(result).toEqual({ ok: false, error: { reason: "not_found" } });
	});
});
