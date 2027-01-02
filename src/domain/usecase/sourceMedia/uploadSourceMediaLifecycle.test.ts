import { describe, expect, it } from "vitest";
import { startSourceMediaUpload } from "./startSourceMediaUpload";
import { uploadSourceMediaPart } from "./uploadSourceMediaPart";
import { completeSourceMediaUpload } from "./completeSourceMediaUpload";
import { abortSourceMediaUpload } from "./abortSourceMediaUpload";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { SourceMediaUploadSession } from "../adapter-interface/repository/SourceMediaRepository";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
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
			operations: ["delete", "register"],
			visibleScope: "tenant",
			roleOrganizationIds: [],
		},
	],
};
const media = {
	id: "media-a",
	tenantId: "tenant-a",
	name: "Example Recording",
	fileKey: "tenants/tenant-a/source-media/media-a",
	durationSeconds: 30,
	contentType: "video/mp4",
	processingState: { kind: "waiting" as const },
	rightsConfirmedAt: "2026-01-01T00:00:00Z",
	registeredByTenantUserId: "user-a",
	registeredAt: "2026-01-01T00:00:00Z",
	retentionExpiresAt: "2026-02-01T00:00:00Z",
};
const makeDeps = (currentActor: PermissionActor = actor) => {
	let session: SourceMediaUploadSession | null = null;
	const calls: string[] = [];
	const sourceMedia = {
		findById: async () => media,
		findUploadSession: async () => session,
		saveUploadSession: async (
			_tenantId: string,
			_id: string,
			value: SourceMediaUploadSession,
		) => {
			session = value;
		},
		deleteUploadSession: async () => {
			session = null;
		},
		delete: async () => {
			calls.push("delete");
		},
		save: async () => undefined,
		findExpired: async () => [],
		findAll: async () => [],
	};
	const files = {
		createMultipartUpload: async () => "upload-a",
		uploadPart: async (_key: string, _uploadId: string, partNumber: number) => {
			calls.push(`part-${partNumber}`);
			return `etag-${partNumber}`;
		},
		completeMultipartUpload: async () => {
			calls.push("complete");
		},
		abortMultipartUpload: async () => {
			calls.push("abort");
		},
		put: async () => undefined,
		get: async () => null,
		delete: async () => undefined,
		head: async (): Promise<never> => {
			throw new Error("not used by this test");
		},
		openStream: async (): Promise<never> => {
			throw new Error("not used by this test");
		},
	};
	return {
		sourceMedia: sourceMedia satisfies SourceMediaRepository,
		files: files satisfies FileStorage,
		grants: { findByTenantUser: async () => currentActor.grants },
		tenantUserOrganizations: new InMemoryTenantUserOrganizationRepository(),
		calls,
		getSession: () => session,
	};
};
describe("source media upload lifecycle", () => {
	it("requires a session, records parts, completes, and removes the session", async () => {
		const deps = makeDeps();
		const input = { actor, tenantId: "tenant-a", sourceMediaId: "media-a" };
		expect(
			await uploadSourceMediaPart(
				{ ...deps },
				{ ...input, partNumber: 1, bytes: new Uint8Array([1]) },
			),
		).toEqual({ ok: false, error: { reason: "upload_not_started" } });
		expect((await startSourceMediaUpload(deps, input)).ok).toBe(true);
		expect(await startSourceMediaUpload(deps, input)).toEqual({
			ok: false,
			error: { reason: "upload_already_started" },
		});
		expect(
			(
				await uploadSourceMediaPart(deps, {
					...input,
					partNumber: 1,
					bytes: new Uint8Array([1]),
				})
			).ok,
		).toBe(true);
		expect((await completeSourceMediaUpload(deps, input)).ok).toBe(true);
		expect(deps.getSession()).toBeNull();
		expect(deps.calls).toContain("complete");
	});
	it("refuses completion without uploaded parts", async () => {
		const deps = makeDeps();
		const input = { actor, tenantId: "tenant-a", sourceMediaId: "media-a" };
		await startSourceMediaUpload(deps, input);
		expect(await completeSourceMediaUpload(deps, input)).toEqual({
			ok: false,
			error: { reason: "upload_incomplete" },
		});
	});
	it("aborts storage and deletes the media record", async () => {
		const deps = makeDeps();
		const input = { actor, tenantId: "tenant-a", sourceMediaId: "media-a" };
		await startSourceMediaUpload(deps, input);
		expect((await abortSourceMediaUpload(deps, input)).ok).toBe(true);
		expect(deps.calls).toEqual(["abort", "delete"]);
		expect(deps.getSession()).toBeNull();
	});
	it("requires register permission for start, part, and complete", async () => {
		const registerActor: PermissionActor = {
			...actor,
			grants: [
				{
					roleKind: "custom",
					permissionCode: "media",
					operations: ["delete", "register"],
					visibleScope: "tenant",
					roleOrganizationIds: [],
				},
			],
		};
		const viewActor: PermissionActor = {
			...actor,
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
		const registerDeps = makeDeps(registerActor);
		const input = {
			actor: registerActor,
			tenantId: "tenant-a",
			sourceMediaId: "media-a",
		};
		expect((await startSourceMediaUpload(registerDeps, input)).ok).toBe(true);
		expect(
			(
				await uploadSourceMediaPart(registerDeps, {
					...input,
					partNumber: 1,
					bytes: new Uint8Array([1]),
				})
			).ok,
		).toBe(true);
		expect((await completeSourceMediaUpload(registerDeps, input)).ok).toBe(
			true,
		);

		const viewDeps = makeDeps(viewActor);
		const viewInput = { ...input, actor: viewActor };
		expect(await startSourceMediaUpload(viewDeps, viewInput)).toEqual({
			ok: false,
			error: { reason: "forbidden" },
		});
		await startSourceMediaUpload(registerDeps, input);
		expect(
			await uploadSourceMediaPart(viewDeps, {
				...viewInput,
				partNumber: 1,
				bytes: new Uint8Array([1]),
			}),
		).toEqual({ ok: false, error: { reason: "forbidden" } });
		expect(await completeSourceMediaUpload(viewDeps, viewInput)).toEqual({
			ok: false,
			error: { reason: "forbidden" },
		});
	});
	it("requires delete permission to abort an upload", async () => {
		const registerActor: PermissionActor = {
			...actor,
			grants: [
				{
					roleKind: "custom",
					permissionCode: "media",
					operations: ["delete", "register"],
					visibleScope: "tenant",
					roleOrganizationIds: [],
				},
			],
		};
		const viewActor: PermissionActor = {
			...actor,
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
		const deps = makeDeps(registerActor);
		const input = {
			actor: registerActor,
			tenantId: "tenant-a",
			sourceMediaId: "media-a",
		};
		await startSourceMediaUpload(deps, input);
		expect(
			await abortSourceMediaUpload(makeDeps(viewActor), {
				...input,
				actor: viewActor,
			}),
		).toEqual({ ok: false, error: { reason: "forbidden" } });
	});
});

describe("source media part size limits", () => {
	const input = { actor, tenantId: "tenant-a", sourceMediaId: "media-a" };
	const MiB = 1024 * 1024;
	const GiB = 1024 * MiB;

	it("refuses a part larger than the part size before it reaches storage", async () => {
		const deps = makeDeps();
		await startSourceMediaUpload(deps, input);
		expect(
			await uploadSourceMediaPart(deps, {
				...input,
				partNumber: 1,
				bytes: new Uint8Array(8 * MiB + 1),
			}),
		).toEqual({ ok: false, error: { reason: "part_too_large" } });
		expect(deps.calls).not.toContain("part-1");
		expect(deps.getSession()?.uploadedParts).toEqual([]);
	});

	it("refuses a part whose number is above 10000", async () => {
		const deps = makeDeps();
		await startSourceMediaUpload(deps, input);
		expect(
			await uploadSourceMediaPart(deps, {
				...input,
				partNumber: 10_001,
				bytes: new Uint8Array([1]),
			}),
		).toEqual({ ok: false, error: { reason: "part_number_out_of_range" } });
		expect(deps.calls).toEqual([]);
	});

	it("refuses a part that takes the media total over 5 GiB", async () => {
		const deps = makeDeps();
		await startSourceMediaUpload(deps, input);
		await deps.sourceMedia.saveUploadSession("tenant-a", "media-a", {
			storageUploadId: "upload-a",
			uploadedParts: [
				{ partNumber: 1, etag: "etag-1", sizeBytes: 5 * GiB - 1 },
			],
		});
		expect(
			await uploadSourceMediaPart(deps, {
				...input,
				partNumber: 2,
				bytes: new Uint8Array([1, 2]),
			}),
		).toEqual({ ok: false, error: { reason: "total_too_large" } });
		expect(deps.calls).not.toContain("part-2");
	});
});
