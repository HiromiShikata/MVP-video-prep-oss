import { describe, expect, it } from "vitest";
import type { ClipExportJob } from "../../entity/clipExportJob";
import { requestExport, runExport } from "./exportClipFile";

const actor = {
	isSuperAdmin: false,
	tenantId: "tenant-a",
	tenantUserId: "user-a",
	tenantUserStatus: "active" as const,
	grants: [
		{
			roleKind: "custom" as const,
			permissionCode: "export" as const,
			operations: ["view", "execute"] as const,
			visibleScope: "tenant" as const,
			roleOrganizationIds: [],
		},
	],
};

const media = {
	id: "media-a",
	tenantId: "tenant-a",
	name: "Example recording",
	fileKey: "tenants/tenant-a/source-media/media-a/original",
	durationSeconds: 60,
	processingState: { kind: "completed" as const },
	rightsConfirmedAt: "2026-01-01T00:00:00.000Z" as const,
	registeredByTenantUserId: "user-a",
	registeredAt: "2026-01-01T00:00:00.000Z" as const,
	retentionExpiresAt: "2026-02-01T00:00:00.000Z" as const,
};

const candidate = {
	id: "candidate-a",
	sourceMediaId: "media-a",
	startSeconds: 1,
	endSeconds: 9,
	title: "Example title",
	reason: "Example reason",
	status: "adopted" as const,
};

const dependencies = (shouldFail = false) => {
	const jobs = new Map<string, ClipExportJob>();
	const files = new Map<string, Uint8Array>();
	return {
		deps: {
			sourceMedia: {
				findById: async () => media,
				findExpired: async () => [],
				save: async () => undefined,
				delete: async () => undefined,
				findAll: async () => [],
				findUploadSession: async () => null,
				saveUploadSession: async () => undefined,
				deleteUploadSession: async () => undefined,
			},
			clipCandidates: {
				findById: async () => candidate,
				findBySourceMedia: async () => [candidate],
				insertIfAbsent: async () => true,
				save: async () => undefined,
			},
			subtitleDrafts: {
				findByClipCandidate: async () => ({
					tenantId: "tenant-a",
					draft: {
						id: "draft-a",
						clipCandidateId: candidate.id,
						status: "draft",
					},
					lines: [
						{
							id: "line-a",
							subtitleDraftId: "draft-a",
							startMs: 0,
							endMs: 1000,
							text: "Example line",
						},
					],
				}),
				save: async () => undefined,
			},
			exportJobs: {
				save: async (job: ClipExportJob) => jobs.set(job.id, job),
				findById: async (_tenantId: string, id: string) => jobs.get(id) ?? null,
				findAll: async () => [...jobs.values()],
			},
			files: {
				put: async (key: string, bytes: Uint8Array) => {
					if (shouldFail) throw new Error("Example storage failure");
					files.set(key, bytes);
				},
				get: async (key: string) => files.get(key) ?? null,
				delete: async () => undefined,
				createMultipartUpload: async () => "upload",
				uploadPart: async () => "etag",
				completeMultipartUpload: async () => undefined,
				abortMultipartUpload: async () => undefined,
			},
		},
		jobs,
	};
};

describe("export clip file use cases", () => {
	it("exports one adopted candidate as UTF-8 SRT", async () => {
		const { deps } = dependencies();
		const result = await requestExport(deps, {
			actor,
			tenantId: "tenant-a",
			exportJobId: "job-a",
			request: { format: "srt", clipCandidateId: "candidate-a" },
		});
		expect(result.ok && result.value.status).toEqual({ kind: "completed" });
		expect(
			new TextDecoder().decode(
				(await deps.files.get(
					"tenants/tenant-a/exports/job-a.srt",
				)) as Uint8Array,
			),
		).toContain("Example line");
	});

	it("records a failed write with a reason and retries the failed job", async () => {
		const failed = dependencies(true);
		const first = await requestExport(failed.deps, {
			actor,
			tenantId: "tenant-a",
			exportJobId: "job-retry",
			request: { format: "srt", clipCandidateId: "candidate-a" },
		});
		expect(first.ok && first.value.status.kind).toBe("failed");
		if (!first.ok) {
			throw new Error("Expected the first export run to produce a failed job");
		}
		if (first.value.status.kind !== "failed") {
			throw new Error("Expected the first export run to produce a failed job");
		}
		const retried = dependencies();
		retried.jobs.set("job-retry", first.value);
		const result = await runExport(retried.deps, {
			actor,
			tenantId: "tenant-a",
			exportJobId: "job-retry",
		});
		expect(result.ok && result.value.status).toEqual({ kind: "completed" });
	});
});
