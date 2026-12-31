import { describe, expect, it } from "vitest";
import { listSourceMedia } from "./listSourceMedia";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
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
describe("listSourceMedia", () => {
	it("returns only the actor tenant media", async () => {
		const result = await listSourceMedia(
			{
				sourceMedia: {
					findById: async () => null,
					findExpired: async () => [],
					save: async () => undefined,
					delete: async () => undefined,
					findAll: async () => [
						{
							id: "media-a",
							tenantId: "tenant-a",
							name: "Example Recording",
							fileKey: "tenants/tenant-a/source-media/media-a",
							durationSeconds: 30,
							processingState: { kind: "waiting" as const },
							rightsConfirmedAt: "2026-01-01T00:00:00Z",
							registeredByTenantUserId: "user-a",
							registeredAt: "2026-01-01T00:00:00Z",
							retentionExpiresAt: "2026-02-01T00:00:00Z",
						},
					],
					findUploadSession: async () => null,
					saveUploadSession: async () => undefined,
					deleteUploadSession: async () => undefined,
				} satisfies SourceMediaRepository,
				grants: { findByTenantUser: async () => actor.grants },
			},
			{ actor, tenantId: "tenant-a" },
		);
		expect(result).toEqual({
			ok: true,
			value: [
				{
					id: "media-a",
					tenantId: "tenant-a",
					name: "Example Recording",
					fileKey: "tenants/tenant-a/source-media/media-a",
					durationSeconds: 30,
					processingState: { kind: "waiting" },
					rightsConfirmedAt: "2026-01-01T00:00:00Z",
					registeredByTenantUserId: "user-a",
					registeredAt: "2026-01-01T00:00:00Z",
					retentionExpiresAt: "2026-02-01T00:00:00Z",
				},
			],
		});
	});
});
