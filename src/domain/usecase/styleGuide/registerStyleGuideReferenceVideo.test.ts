import { describe, expect, it } from "vitest";
import { notUsedFileStreamMethods } from "../testDoubles";
import { registerStyleGuideReferenceVideo } from "./registerStyleGuideReferenceVideo";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { StyleGuideReferenceVideo } from "../../entity/styleGuideReferenceVideo";
import type { FileStorage } from "../adapter-interface/external/FileStorage";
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
			operations: ["register"],
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
	],
};
describe("registerStyleGuideReferenceVideo", () => {
	it("registers metadata before multipart bytes are uploaded", async () => {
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
					saveReferenceVideo: async (value: StyleGuideReferenceVideo) => {
						stored.push(value);
					},
				},
				grants: { findByTenantUser: async () => actor.grants },
				tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
				files: {
					...notUsedFileStreamMethods,
					put: async (key: string, bytes: Uint8Array) => {
						stored.push([key, bytes]);
					},
					get: async () => null,
					delete: async () => undefined,
					createMultipartUpload: async () => "upload-a",
					uploadPart: async () => "etag-a",
					completeMultipartUpload: async () => undefined,
					abortMultipartUpload: async () => undefined,
				} satisfies FileStorage,
			},
			{
				actor,
				tenantId: "tenant-a",
				styleGuideId: "guide-a",
				referenceVideoId: "video-a",
				bytes: new Uint8Array([1, 2, 3]),
				durationSeconds: 45,
				contentType: "video/mp4",
			},
		);
		expect(result.ok && result.value).toMatchObject({
			fileKey: "tenants/tenant-a/reference-videos/video-a",
			durationSeconds: 45,
		});
		expect(stored).toHaveLength(1);
	});
});
