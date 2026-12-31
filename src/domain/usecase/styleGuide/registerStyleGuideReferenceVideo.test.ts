import { describe, expect, it } from "vitest";
import { registerStyleGuideReferenceVideo } from "./registerStyleGuideReferenceVideo";
import type { PermissionActor } from "../../entity/permissionDecision";
const actor: PermissionActor = {
	tenantId: "tenant-a",
	tenantUserId: "user-a",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "custom",
			permissionCode: "media",
			operations: ["register"],
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
	],
};
describe("registerStyleGuideReferenceVideo", () => {
	it("stores bytes at the canonical key and registers the video", async () => {
		const stored: unknown[] = [];
		const result = await registerStyleGuideReferenceVideo(
			{
				styleGuides: {
					findById: async () => ({
						id: "guide-a",
						tenantId: "tenant-a",
						name: "Example Guide",
						updatedAt: "2026-01-01T00:00:00Z",
					}),
					saveReferenceVideo: async (value: unknown) => stored.push(value),
				},
				grants: { findByTenantUser: async () => actor.grants },
				files: {
					put: async (key: string, bytes: Uint8Array) =>
						stored.push([key, bytes]),
					get: async () => null,
					delete: async () => undefined,
				},
			},
			{
				actor,
				tenantId: "tenant-a",
				styleGuideId: "guide-a",
				referenceVideoId: "video-a",
				bytes: new Uint8Array([1, 2, 3]),
				durationSeconds: 45,
			},
		);
		expect(result.ok && result.value).toMatchObject({
			fileKey: "tenants/tenant-a/reference-videos/video-a",
			durationSeconds: 45,
		});
		expect(stored).toHaveLength(2);
	});
});
