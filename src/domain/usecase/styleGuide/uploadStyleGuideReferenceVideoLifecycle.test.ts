import { describe, expect, it } from "vitest";
import { notUsedFileStreamMethods } from "../testDoubles";
import { abortStyleGuideReferenceVideoUpload } from "./abortStyleGuideReferenceVideoUpload";
import { completeStyleGuideReferenceVideoUpload } from "./completeStyleGuideReferenceVideoUpload";
import { startStyleGuideReferenceVideoUpload } from "./startStyleGuideReferenceVideoUpload";
import { uploadStyleGuideReferenceVideoPart } from "./uploadStyleGuideReferenceVideoPart";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import type { FileStorage } from "../adapter-interface/external/FileStorage";
import type { SourceMediaUploadSession } from "../adapter-interface/repository/StyleGuideRepository";
import { InMemoryTenantUserOrganizationRepository } from "../testDoubles";

const guide = {
	id: "guide-a",
	tenantId: "tenant-a",
	name: "Example Guide",
	updatedAt: "2026-01-01T00:00:00Z" as const,
	createdByTenantUserId: "user-a",
};
const video = {
	id: "video-a",
	styleGuideId: "guide-a",
	fileKey: "tenants/tenant-a/reference-videos/video-a",
	durationSeconds: 30,
	kind: "finished" as const,
	contentType: "video/mp4",
};
const makeActor = (
	operations: ("view" | "register" | "delete")[],
): PermissionActor => ({
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "user-a",
	tenantUserStatus: "active",
	grants: [
		{
			roleKind: "custom",
			permissionCode: "media",
			operations,
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
	],
});

const makeDependencies = () => {
	let session: SourceMediaUploadSession | null = null;
	const repository: StyleGuideRepository = {
		findById: async () => guide,
		findRules: async () => [],
		save: async () => undefined,
		saveRule: async () => undefined,
		findRule: async () => null,
		findAll: async () => [],
		saveReferenceVideo: async () => undefined,
		findReferenceVideos: async () => [video],
		findReferenceVideo: async () => video,
		findReferenceVideoUploadSession: async () => session,
		saveReferenceVideoUploadSession: async (
			_styleGuideId,
			_referenceVideoId,
			newSession,
		) => {
			session = newSession;
		},
		deleteReferenceVideoUploadSession: async () => {
			session = null;
		},
		deleteReferenceVideo: async () => undefined,
	};
	const storage: FileStorage = {
		...notUsedFileStreamMethods,
		put: async () => undefined,
		get: async () => null,
		delete: async () => undefined,
		createMultipartUpload: async () => "upload-a",
		uploadPart: async (_fileKey, _uploadId, partNumber) => `etag-${partNumber}`,
		completeMultipartUpload: async () => undefined,
		abortMultipartUpload: async () => undefined,
	};
	return {
		styleGuides: repository,
		files: storage,
		getSession: () => session,
	};
};

describe("style guide reference video upload permissions", () => {
	it("allows register members to start, upload, and complete", async () => {
		const dependencies = makeDependencies();
		const actor = makeActor(["register"]);
		const input = {
			actor,
			tenantId: "tenant-a",
			styleGuideId: "guide-a",
			referenceVideoId: "video-a",
		};
		expect(
			(
				await startStyleGuideReferenceVideoUpload(
					{
						...dependencies,
						grants: { findByTenantUser: async () => actor.grants },
						tenantUserOrganizations:
							new InMemoryTenantUserOrganizationRepository(),
					},
					input,
				)
			).ok,
		).toBe(true);
		expect(
			(
				await uploadStyleGuideReferenceVideoPart(
					{
						...dependencies,
						grants: { findByTenantUser: async () => actor.grants },
						tenantUserOrganizations:
							new InMemoryTenantUserOrganizationRepository(),
					},
					{ ...input, partNumber: 1, bytes: new Uint8Array([1, 2]) },
				)
			).ok,
		).toBe(true);
		expect(
			(
				await completeStyleGuideReferenceVideoUpload(
					{
						...dependencies,
						grants: { findByTenantUser: async () => actor.grants },
						tenantUserOrganizations:
							new InMemoryTenantUserOrganizationRepository(),
					},
					input,
				)
			).ok,
		).toBe(true);
	});

	it("rejects a view-only member for every upload operation", async () => {
		const dependencies = makeDependencies();
		const registerActor = makeActor(["register"]);
		const viewActor = makeActor(["view"]);
		const registerDependencies = {
			...dependencies,
			grants: { findByTenantUser: async () => registerActor.grants },
			tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
		};
		const viewDependencies = {
			...dependencies,
			grants: { findByTenantUser: async () => viewActor.grants },
			tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
		};
		const input = {
			tenantId: "tenant-a",
			styleGuideId: "guide-a",
			referenceVideoId: "video-a",
		};
		await startStyleGuideReferenceVideoUpload(registerDependencies, {
			...input,
			actor: registerActor,
		});
		for (const result of [
			await startStyleGuideReferenceVideoUpload(viewDependencies, {
				...input,
				actor: viewActor,
			}),
			await uploadStyleGuideReferenceVideoPart(viewDependencies, {
				...input,
				actor: viewActor,
				partNumber: 1,
				bytes: new Uint8Array([1]),
			}),
			await completeStyleGuideReferenceVideoUpload(viewDependencies, {
				...input,
				actor: viewActor,
			}),
			await abortStyleGuideReferenceVideoUpload(viewDependencies, {
				...input,
				actor: viewActor,
			}),
		]) {
			expect(result).toEqual({ ok: false, error: { reason: "forbidden" } });
		}
	});
});
