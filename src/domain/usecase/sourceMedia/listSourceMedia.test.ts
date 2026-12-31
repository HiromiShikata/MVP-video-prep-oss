import { describe, expect, it } from "vitest";
import { listSourceMedia } from "./listSourceMedia";
import type { PermissionActor } from "../../entity/permissionDecision";
const actor: PermissionActor = {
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
describe("listSourceMedia", () => {
	it("returns only the actor tenant media", async () => {
		const result = await listSourceMedia(
			{
				sourceMedia: {
					findAll: async () => [{ id: "media-a", tenantId: "tenant-a" }],
				},
				grants: { findByTenantUser: async () => actor.grants },
			},
			{ actor, tenantId: "tenant-a" },
		);
		expect(result).toEqual({
			ok: true,
			value: [{ id: "media-a", tenantId: "tenant-a" }],
		});
	});
});
