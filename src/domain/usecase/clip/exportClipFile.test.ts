import { describe, expect, it } from "vitest";
import type { ClipExportJob } from "../../entity/clipExportJob";
import {
	downloadExport,
	getExport,
	listExports,
	requestExport,
	runExport,
} from "./exportClipFile";

const notUsed = (): Promise<never> =>
	Promise.reject(new Error("not used by this test"));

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
		{
			roleKind: "custom" as const,
			permissionCode: "media" as const,
			operations: ["view"] as const,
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
	status: "adopted" as "adopted" | "excluded",
};

const dependencies = (
	shouldFail = false,
	options: {
		candidates?: (typeof candidate)[];
		medias?: (typeof media)[];
		createdAt?: string | Record<string, string>;
		subtitleLines?: Record<
			string,
			{ startMs: number; endMs: number; text: string }[]
		>;
	} = {},
) => {
	const jobs = new Map<string, ClipExportJob>();
	const files = new Map<string, Uint8Array>();
	const candidates = options.candidates ?? [candidate];
	const medias = options.medias ?? [media];
	const subtitleLines = options.subtitleLines ?? {
		[candidate.id]: [{ startMs: 0, endMs: 1000, text: "Example line" }],
	};
	return {
		deps: {
			clock: { now: () => "2026-01-01T00:00:00.000Z" },
			sourceMedia: {
				findById: async (_tenantId: string, id: string) =>
					medias.find((item) => item.id === id) ?? null,
				findExpired: async () => [],
				save: async () => undefined,
				delete: async () => undefined,
				findAll: async () => medias,
				findUploadSession: async () => null,
				saveUploadSession: async () => undefined,
				deleteUploadSession: async () => undefined,
			},
			clipCandidates: {
				findById: async (_tenantId: string, id: string) =>
					candidates.find((item) => item.id === id) ?? null,
				findBySourceMedia: async () => candidates,
				insertIfAbsent: async () => true,
				save: async () => undefined,
			},
			subtitleDrafts: {
				findByClipCandidate: async (
					_tenantId: string,
					clipCandidateId: string,
				) => ({
					tenantId: "tenant-a",
					draft: {
						id: "draft-a",
						clipCandidateId: candidate.id,
						status: "draft",
					},
					lines: (subtitleLines[clipCandidateId] ?? []).map((line, index) => ({
						...line,
						id: `line-${index}`,
						subtitleDraftId: `draft-${clipCandidateId}`,
					})),
				}),
				save: async () => undefined,
			},
			exportJobs: {
				save: async (job: ClipExportJob) => jobs.set(job.id, job),
				findById: async (_tenantId: string, id: string) => jobs.get(id) ?? null,
				findAll: async () => [...jobs.values()],
				findCreatedAt: async (_tenantId: string, id: string) =>
					typeof options.createdAt === "string"
						? options.createdAt
						: (options.createdAt?.[id] ?? "2026-01-01T00:00:00.000Z"),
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
				head: notUsed,
				openStream: notUsed,
			},
			tenantUserOrganizations: {
				save: notUsed,
				findByTenant: notUsed,
				findByTenantUser: notUsed,
				replaceForTenantUser: notUsed,
				findByTenantUserIds: async (tenantUserIds: readonly string[]) =>
					tenantUserIds.map((tenantUserId) => ({
						id: `${tenantUserId}-organization`,
						tenantId: "tenant-a",
						tenantUserId,
						organizationId: `${tenantUserId}-organization`,
					})),
			},
		},
		jobs,
		files,
	};
};

describe("export clip file use cases", () => {
	it("exports one adopted candidate as UTF-8 SRT", async () => {
		const { deps } = dependencies();
		const result = await requestExport(deps, {
			actor,
			tenantId: "tenant-a",
			exportJobId: "job-a",
			request: { format: "srt", clipCandidateIds: ["candidate-a"] },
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

	it.each([
		{
			name: "preserves the relative timestamp of a single candidate",
			candidates: [{ ...candidate, startSeconds: 10, endSeconds: 20 }],
			lines: {
				[candidate.id]: [{ startMs: 2000, endMs: 3000, text: "Relative" }],
			},
			expectedCue: "00:00:02,000 --> 00:00:03,000",
		},
		{
			name: "offsets the next candidate by the previous candidate length",
			candidates: [
				{ ...candidate, startSeconds: 0, endSeconds: 30 },
				{ ...candidate, id: "candidate-b", startSeconds: 30, endSeconds: 60 },
			],
			lines: {
				[candidate.id]: [{ startMs: 0, endMs: 1000, text: "First" }],
				"candidate-b": [{ startMs: 2000, endMs: 3000, text: "Second" }],
			},
			expectedCue: "00:00:32,000 --> 00:00:33,000",
		},
	])("$name", async ({ candidates, lines, expectedCue }) => {
		const { deps } = dependencies(false, { candidates, subtitleLines: lines });
		const result = await requestExport(deps, {
			actor,
			tenantId: "tenant-a",
			exportJobId: "job-timing",
			request: {
				format: "srt",
				clipCandidateIds: candidates.map((item) => item.id),
			},
		});
		expect(result.ok).toBe(true);
		expect(
			new TextDecoder().decode(
				(await deps.files.get(
					"tenants/tenant-a/exports/job-timing.srt",
				)) as Uint8Array,
			),
		).toContain(expectedCue);
	});

	it("forbids an export-view request by user-c when the export exists in its tenant", async () => {
		const { deps, jobs } = dependencies();
		jobs.set("existing-export", {
			id: "existing-export",
			tenantId: "tenant-a",
			sourceMediaId: media.id,
			clipCandidateIds: [candidate.id],
			format: "srt",
			status: { kind: "completed" },
			fileKey: "tenants/tenant-a/exports/existing-export.srt",
		});
		const result = await getExport(deps, {
			actor: { ...actor, tenantUserId: "user-c", grants: [] },
			tenantId: "tenant-a",
			exportJobId: "existing-export",
		});
		expect(result).toEqual({ ok: false, error: { reason: "forbidden" } });
	});

	it.each([
		{
			name: "listExports forbids an actor who can view only media-a",
			operation: "list" as const,
			actor: {
				...actor,
				grants: [
					{
						...actor.grants[0],
						visibleScope: "organization" as const,
						roleOrganizationIds: ["user-a-organization"],
					},
				],
			},
			listed: false,
		},
		{
			name: "getExport forbids an actor who can view only media-a",
			operation: "get" as const,
			actor: {
				...actor,
				grants: [
					{
						...actor.grants[0],
						visibleScope: "organization" as const,
						roleOrganizationIds: ["user-a-organization"],
					},
				],
			},
			listed: false,
		},
		{
			name: "downloadExport forbids an actor who can view only media-a",
			operation: "download" as const,
			actor: {
				...actor,
				grants: [
					{
						...actor.grants[0],
						visibleScope: "organization" as const,
						roleOrganizationIds: ["user-a-organization"],
					},
				],
			},
			listed: false,
		},
		{
			name: "lists, gets and downloads for an actor who can view both media",
			operation: "all" as const,
			actor: {
				...actor,
				grants: [
					{
						...actor.grants[0],
						visibleScope: "organization" as const,
						roleOrganizationIds: ["user-a-organization", "user-b-organization"],
					},
					{
						...actor.grants[1],
						visibleScope: "organization" as const,
						roleOrganizationIds: ["user-a-organization", "user-b-organization"],
					},
				],
			},
			listed: true,
		},
	])("$name", async ({ actor, listed, operation }) => {
		const mediaB = {
			...media,
			id: "media-b",
			registeredByTenantUserId: "user-b",
		};
		const candidateB = {
			...candidate,
			id: "candidate-b",
			sourceMediaId: mediaB.id,
		};
		const { deps, jobs, files } = dependencies(false, {
			candidates: [candidate, candidateB],
			medias: [media, mediaB],
		});
		const job: ClipExportJob = {
			id: "mixed-export",
			tenantId: "tenant-a",
			sourceMediaId: media.id,
			clipCandidateIds: [candidate.id, candidateB.id],
			format: "csv",
			status: { kind: "completed" },
			fileKey: "tenants/tenant-a/exports/mixed-export.csv",
			fileName: "mixed.csv",
		};
		jobs.set(job.id, job);
		files.set(job.fileKey as string, new TextEncoder().encode("export"));

		const listedExports = await listExports(deps, {
			actor,
			tenantId: "tenant-a",
		});
		if (operation === "list" || operation === "all") {
			expect(
				listedExports.ok && listedExports.value.map((item) => item.id),
			).toEqual(listed ? [job.id] : []);
		}
		const fetched = await getExport(deps, {
			actor,
			tenantId: "tenant-a",
			exportJobId: job.id,
		});
		if (operation === "get" || operation === "all") {
			expect(fetched).toEqual(
				listed
					? { ok: true, value: job }
					: { ok: false, error: { reason: "forbidden" } },
			);
		}
		if (operation === "download" || operation === "all") {
			const downloaded = await downloadExport(deps, {
				actor,
				tenantId: "tenant-a",
				exportJobId: job.id,
			});
			expect(downloaded).toEqual(
				listed
					? expect.objectContaining({ ok: true })
					: { ok: false, error: { reason: "forbidden" } },
			);
		}
	});

	it.each([
		{
			name: "forbids a non-adopted candidate of media outside the actor's scope",
			mediaOwner: "user-b",
			reason: "forbidden",
		},
		{
			name: "reports a non-adopted candidate of media inside the actor's scope as not adopted",
			mediaOwner: "user-a",
			reason: "candidate_not_adopted",
		},
	])("$name", async ({ mediaOwner, reason }) => {
		const mediaB = {
			...media,
			id: "media-b",
			registeredByTenantUserId: mediaOwner,
		};
		const excludedB = {
			...candidate,
			id: "candidate-b",
			sourceMediaId: mediaB.id,
			status: "excluded" as const,
		};
		const { deps } = dependencies(false, {
			candidates: [candidate, excludedB],
			medias: [media, mediaB],
		});
		const scopedActor = {
			...actor,
			grants: [
				{
					...actor.grants[0],
					visibleScope: "organization" as const,
					roleOrganizationIds: ["user-a-organization"],
				},
			],
		};
		const result = await requestExport(deps, {
			actor: scopedActor,
			tenantId: "tenant-a",
			exportJobId: "job-scope-order",
			request: { format: "csv", clipCandidateIds: ["candidate-b"] },
		});
		expect(result).toEqual({ ok: false, error: { reason } });
	});

	it("records a failed write with a reason and retries the failed job", async () => {
		const failed = dependencies(true);
		const first = await requestExport(failed.deps, {
			actor,
			tenantId: "tenant-a",
			exportJobId: "job-retry",
			request: { format: "srt", clipCandidateIds: ["candidate-a"] },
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

	it("pins the requested-order filename through title changes and downloads", async () => {
		const { deps, jobs } = dependencies(false, {
			candidates: [
				candidate,
				{ ...candidate, id: "candidate-b", title: "Second" },
			],
			subtitleLines: {
				[candidate.id]: [{ startMs: 0, endMs: 1000, text: "First" }],
				"candidate-b": [{ startMs: 0, endMs: 1000, text: "Second" }],
			},
		});
		const requested = await requestExport(deps, {
			actor,
			tenantId: "tenant-a",
			exportJobId: "job-file-name",
			request: {
				format: "srt",
				clipCandidateIds: ["candidate-a", "candidate-b"],
			},
		});
		if (!requested.ok) throw new Error(JSON.stringify(requested));
		expect(requested.ok && requested.value.fileName).toBe(
			"Example title ほか 1 件.srt",
		);
		candidate.title = "Changed after request";
		const downloaded = await downloadExport(deps, {
			actor,
			tenantId: "tenant-a",
			exportJobId: "job-file-name",
		});
		expect(downloaded.ok && downloaded.value.fileName).toBe(
			"Example title ほか 1 件.srt",
		);
		const listed = await listExports(deps, { actor, tenantId: "tenant-a" });
		expect(listed.ok && listed.value[0]?.fileName).toBe(
			"Example title ほか 1 件.srt",
		);
		expect(jobs.get("job-file-name")?.fileName).toBe(
			"Example title ほか 1 件.srt",
		);
	});

	it("lists visible export history newest first", async () => {
		const older: ClipExportJob = {
			id: "older",
			tenantId: "tenant-a",
			sourceMediaId: media.id,
			clipCandidateIds: [candidate.id],
			format: "srt",
			status: { kind: "completed" },
			fileKey: "older.srt",
			fileName: "older.srt",
		};
		const newer: ClipExportJob = {
			...older,
			id: "newer",
			fileName: "newer.srt",
		};
		const history = dependencies(false, {
			candidates: [candidate],
			createdAt: {
				newer: "2026-02-01T00:00:00.000Z",
				older: "2026-01-01T00:00:00.000Z",
			},
		});
		history.jobs.set(older.id, older);
		history.jobs.set(newer.id, newer);
		const listed = await listExports(history.deps, {
			actor,
			tenantId: "tenant-a",
		});
		expect(listed.ok && listed.value.map((job) => job.id)).toEqual([
			"newer",
			"older",
		]);
	});
});
