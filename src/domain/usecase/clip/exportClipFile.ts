import type { ClipExportJob } from "../../entity/clipExportJob";
import {
	buildExportFileName,
	buildClipTableCsv,
	buildSubtitleSrt,
} from "../../entity/clipExportJob";
import type { ClipSubtitleLine } from "../../entity/clipSubtitle";
import type { PermissionCode } from "../../entity/permission";
import type { ClipCandidate } from "../../entity/clipCandidate";
import type {
	PermissionActor,
	PermissionGrant,
} from "../../entity/permissionDecision";
import type { SourceMedia } from "../../entity/sourceMedia";
import { fail, succeed, type DomainResult } from "../../result";
import type { ClipCandidateRepository } from "../adapter-interface/repository/ClipCandidateRepository";
import type { ClipExportJobRepository } from "../adapter-interface/repository/ClipExportJobRepository";
import type { Clock } from "../adapter-interface/external/Clock";
import type { FileStorage } from "../adapter-interface/external/FileStorage";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { ClipUseCaseError } from "./ClipUseCaseError";
import { permitMediaAccess } from "./permitMediaAccess";
import {
	mediaOrganizationIds,
	organizationIdsOfMedia,
	organizationIdsOfMediaRegistrants,
	type MediaOrganizationDependencies,
} from "./mediaOrganizations";

export type ExportClipFileDependencies = {
	sourceMedia: SourceMediaRepository;
	clipCandidates: Pick<
		ClipCandidateRepository,
		"findById" | "findBySourceMedia"
	>;
	subtitleDrafts: {
		findByClipCandidate(
			tenantId: string,
			clipCandidateId: string,
		): Promise<{ lines: readonly ClipSubtitleLine[] } | null>;
	};
	exportJobs: ClipExportJobRepository;
	files: FileStorage;
	clock?: Clock;
	tenantUserOrganizations: MediaOrganizationDependencies["tenantUserOrganizations"];
};

export type ExportClipFileInput = {
	format: "srt" | "csv";
	clipCandidateIds: readonly string[];
};

export type ExportedFile = {
	fileName: string;
	contentType: string;
	body: Uint8Array;
};
type ExportActor = Omit<PermissionActor, "grants"> & {
	grants: readonly Partial<PermissionGrant>[];
};
export type ExportContext = { actor: ExportActor; tenantId: string };

export type ExportHistoryItem = ClipExportJob & {
	createdAt: string;
};

const contentTypeOf = (format: ClipExportJob["format"]): string =>
	format === "srt"
		? "application/x-subrip; charset=utf-8"
		: "text/csv; charset=utf-8";

const mediaAllowed = (
	context: ExportContext,
	media: SourceMedia,
	permissionCode: PermissionCode,
	operation: "view" | "execute",
	organizationIds: readonly string[],
): boolean =>
	permitMediaAccess({
		actor: context.actor as PermissionActor,
		tenantId: context.tenantId,
		permissionCode,
		operation,
		createdByTenantUserId: media.registeredByTenantUserId,
		organizationIds,
	});

const buildCsv = (candidates: readonly ClipCandidate[]): string =>
	buildClipTableCsv(
		candidates.map((candidate, index) => ({
			number: index + 1,
			title: candidate.title,
			startSeconds: candidate.startSeconds,
			endSeconds: candidate.endSeconds,
			reason: candidate.reason,
		})),
	);

const buildSrt = (
	groups: readonly {
		candidate: ClipCandidate;
		lines: readonly ClipSubtitleLine[];
	}[],
): DomainResult<string, ClipUseCaseError> => {
	const adjusted: ClipSubtitleLine[] = [];
	let offsetMs = 0;
	for (const group of groups) {
		if (group.lines.length === 0)
			return fail({ reason: "subtitle_lines_missing" });
		for (const line of group.lines) {
			adjusted.push({
				...line,
				startMs: line.startMs + offsetMs,
				endMs: line.endMs + offsetMs,
			});
		}
		offsetMs += Math.round(
			(group.candidate.endSeconds - group.candidate.startSeconds) * 1000,
		);
	}
	const built = buildSubtitleSrt(adjusted);
	return built.ok
		? succeed(built.value)
		: fail({ reason: "invalid_input", detail: "subtitle_lines" });
};

const candidatesFor = async (
	deps: ExportClipFileDependencies,
	tenantId: string,
	ids: readonly string[],
	actor: ExportActor,
): Promise<
	DomainResult<
		{ candidates: ClipCandidate[]; media: SourceMedia[] },
		ClipUseCaseError
	>
> => {
	if (ids.length === 0) return fail({ reason: "invalid_input" });
	const candidates: ClipCandidate[] = [];
	const media: SourceMedia[] = [];
	for (const id of ids) {
		const candidate = await deps.clipCandidates.findById(tenantId, id);
		if (!candidate) return fail({ reason: "not_found" });
		const source = await deps.sourceMedia.findById(
			tenantId,
			candidate.sourceMediaId,
		);
		if (!source) return fail({ reason: "not_found" });
		if (
			!mediaAllowed(
				{ actor, tenantId },
				source,
				"export",
				"execute",
				await organizationIdsOfMedia(deps, source),
			)
		)
			return fail({ reason: "forbidden" });
		if (candidate.status !== "adopted")
			return fail({ reason: "candidate_not_adopted" });
		candidates.push(candidate);
		media.push(source);
	}
	return succeed({ candidates, media });
};

const contentFor = async (
	deps: ExportClipFileDependencies,
	job: ClipExportJob,
	candidates: readonly ClipCandidate[],
): Promise<DomainResult<string, ClipUseCaseError>> => {
	if (job.format === "csv") return succeed(buildCsv(candidates));
	const groups = [];
	for (const candidate of candidates) {
		const draft = await deps.subtitleDrafts.findByClipCandidate(
			job.tenantId,
			candidate.id,
		);
		groups.push({ candidate, lines: draft?.lines ?? [] });
	}
	return buildSrt(groups);
};

const storeExport = async (
	deps: ExportClipFileDependencies,
	job: ClipExportJob,
	body: string,
): Promise<ClipExportJob> => {
	const fileKey = `tenants/${job.tenantId}/exports/${job.id}.${job.format}`;
	try {
		await deps.files.put(fileKey, new TextEncoder().encode(body));
		const completed = {
			...job,
			status: { kind: "completed" as const },
			fileKey,
		};
		await deps.exportJobs.save(completed);
		return completed;
	} catch (error) {
		const failed = {
			...job,
			status: {
				kind: "failed" as const,
				reason: "Export file could not be stored. Run the export again.",
				reasonCode: "export_storage_failed" as const,
			},
			fileKey: null,
		};
		console.error("export file storage failed", {
			jobId: job.id,
			error: error instanceof Error ? error.message : String(error),
		});
		await deps.exportJobs.save(failed);
		return failed;
	}
};

export type ExportVisibilityDependencies = Pick<
	ExportClipFileDependencies,
	"sourceMedia" | "clipCandidates" | "tenantUserOrganizations"
>;

const jobCandidates = async (
	deps: Pick<ExportVisibilityDependencies, "clipCandidates">,
	job: ClipExportJob,
): Promise<ClipCandidate[]> => {
	const ids = job.clipCandidateIds;
	const result: ClipCandidate[] = [];
	for (const id of ids) {
		const candidate = await deps.clipCandidates.findById(job.tenantId, id);
		if (candidate) result.push(candidate);
	}
	return result;
};

const jobMedia = async (
	deps: ExportVisibilityDependencies,
	job: ClipExportJob,
): Promise<SourceMedia[] | null> => {
	const candidates = await jobCandidates(deps, job);
	const media: SourceMedia[] = [];
	for (const candidate of candidates) {
		const source = await deps.sourceMedia.findById(
			job.tenantId,
			candidate.sourceMediaId,
		);
		if (!source) return null;
		media.push(source);
	}
	return media;
};

const jobMediaAllowed = async (
	deps: ExportVisibilityDependencies,
	input: ExportContext,
	job: ClipExportJob,
	permissionCode: PermissionCode,
	operation: "view" | "execute",
	organizationIdsByMediaId?: ReadonlyMap<string, readonly string[]>,
): Promise<boolean | null> => {
	const media = await jobMedia(deps, job);
	if (!media) return null;
	for (const source of media) {
		if (
			!mediaAllowed(
				input,
				source,
				permissionCode,
				operation,
				organizationIdsByMediaId?.get(source.id) ??
					(await organizationIdsOfMedia(deps, source)),
			)
		)
			return false;
	}
	return true;
};

export const requestExport = async (
	deps: ExportClipFileDependencies,
	input: ExportContext & {
		exportJobId: string;
		request: ExportClipFileInput;
		createdAt?: string;
	},
): Promise<DomainResult<ClipExportJob, ClipUseCaseError>> => {
	const ids = input.request.clipCandidateIds;
	const resolved = await candidatesFor(deps, input.tenantId, ids, input.actor);
	if (!resolved.ok) return resolved;
	const firstMedia = resolved.value.media[0];
	if (!firstMedia) return fail({ reason: "not_found" });
	const job: ClipExportJob = {
		id: input.exportJobId,
		tenantId: input.tenantId,
		sourceMediaId: firstMedia.id,
		clipCandidateIds: ids,
		format: input.request.format,
		status: { kind: "processing" },
		fileKey: null,
		fileName: buildExportFileName({
			firstTitle: resolved.value.candidates[0]?.title ?? "",
			additionalCount: ids.length - 1,
			format: input.request.format,
		}),
	};
	const createdAt = input.createdAt ?? deps.clock?.now();
	const content = await contentFor(deps, job, resolved.value.candidates);
	if (!content.ok) return content;
	await deps.exportJobs.save(job, createdAt);
	return succeed(await storeExport(deps, job, content.value));
};

export const runExport = async (
	deps: ExportClipFileDependencies,
	input: ExportContext & { exportJobId: string },
	existingJob?: ClipExportJob,
): Promise<DomainResult<ClipExportJob, ClipUseCaseError>> => {
	const job =
		existingJob ??
		(await deps.exportJobs.findById(input.tenantId, input.exportJobId));
	if (!job) return fail({ reason: "not_found" });
	const allowed = await jobMediaAllowed(deps, input, job, "export", "execute");
	if (allowed === null) return fail({ reason: "not_found" });
	if (!allowed) return fail({ reason: "forbidden" });
	if (job.status.kind !== "failed")
		return fail({ reason: "already_in_status" });
	const candidates = await jobCandidates(deps, job);
	const processing = { ...job, status: { kind: "processing" as const } };
	const content = await contentFor(deps, processing, candidates);
	if (!content.ok) return content;
	await deps.exportJobs.save(processing);
	return succeed(await storeExport(deps, processing, content.value));
};

export const organizationIdsByMediaId = async (
	deps: MediaOrganizationDependencies,
	allMedia: readonly SourceMedia[],
): Promise<ReadonlyMap<string, readonly string[]>> => {
	const organizations = await organizationIdsOfMediaRegistrants(deps, allMedia);
	return new Map(
		allMedia.map((media) => [
			media.id,
			mediaOrganizationIds(organizations, media),
		]),
	);
};

/**
 * The single visibility rule of an export: the actor may view the export, its
 * source media, and every candidate's media. The export list and the dashboard count both use it.
 */
export const isExportJobVisible = async (
	deps: ExportVisibilityDependencies,
	input: ExportContext,
	job: ClipExportJob,
	organizationIdsByMedia: ReadonlyMap<string, readonly string[]>,
): Promise<boolean> => {
	const sourceMedia = await deps.sourceMedia.findById(
		job.tenantId,
		job.sourceMediaId,
	);
	if (!sourceMedia) return false;
	const sourceExportable = mediaAllowed(
		input,
		sourceMedia,
		"export",
		"view",
		organizationIdsByMedia.get(sourceMedia.id) ?? [],
	);
	const allowed = await jobMediaAllowed(
		deps,
		input,
		job,
		"export",
		"view",
		organizationIdsByMedia,
	);
	const mediaViewable = await jobMediaAllowed(
		deps,
		input,
		job,
		"media",
		"view",
		organizationIdsByMedia,
	);
	return sourceExportable && allowed === true && mediaViewable === true;
};

export const listExports = async (
	deps: ExportClipFileDependencies,
	input: ExportContext,
): Promise<DomainResult<readonly ExportHistoryItem[], ClipUseCaseError>> => {
	const visible: ExportHistoryItem[] = [];
	const jobs = await deps.exportJobs.findAll(input.tenantId);
	const allMedia = await deps.sourceMedia.findAll(input.tenantId);
	const organizationIdsByMedia = await organizationIdsByMediaId(deps, allMedia);
	for (const job of jobs) {
		if (await isExportJobVisible(deps, input, job, organizationIdsByMedia)) {
			const createdAt = await deps.exportJobs.findCreatedAt?.(
				input.tenantId,
				job.id,
			);
			if (createdAt === undefined || createdAt === null) {
				console.error("export creation time missing", { jobId: job.id });
				continue;
			}
			visible.push({ ...job, createdAt });
		}
	}
	return succeed(
		visible.sort((left, right) =>
			right.createdAt.localeCompare(left.createdAt),
		),
	);
};

export const listAdoptedClipCandidates = async (
	deps: ExportClipFileDependencies,
	input: ExportContext,
): Promise<DomainResult<readonly ClipCandidate[], ClipUseCaseError>> => {
	const allMedia = await deps.sourceMedia.findAll(input.tenantId);
	const adopted: ClipCandidate[] = [];
	for (const media of allMedia) {
		const organizationIds = await organizationIdsOfMedia(deps, media);
		if (
			!mediaAllowed(input, media, "export", "view", organizationIds) ||
			!mediaAllowed(input, media, "media", "view", organizationIds)
		) {
			continue;
		}
		const candidates = await deps.clipCandidates.findBySourceMedia(
			input.tenantId,
			media.id,
		);
		adopted.push(
			...candidates.filter((candidate) => candidate.status === "adopted"),
		);
	}
	return succeed(adopted);
};

export const getExport = async (
	deps: ExportClipFileDependencies,
	input: ExportContext & { exportJobId: string },
): Promise<DomainResult<ClipExportJob, ClipUseCaseError>> => {
	const job = await deps.exportJobs.findById(input.tenantId, input.exportJobId);
	if (!job) return fail({ reason: "not_found" });
	if (
		input.actor.tenantId === input.tenantId &&
		!input.actor.grants.some(
			(grant) =>
				grant.permissionCode === "export" && grant.operations?.includes("view"),
		) &&
		!input.actor.isSuperAdmin
	)
		return fail({ reason: "forbidden" });
	const allowed = await jobMediaAllowed(deps, input, job, "export", "view");
	if (allowed === null) return fail({ reason: "not_found" });
	return allowed ? succeed(job) : fail({ reason: "forbidden" });
};

export const downloadExport = async (
	deps: ExportClipFileDependencies,
	input: ExportContext & { exportJobId: string },
): Promise<DomainResult<ExportedFile, ClipUseCaseError>> => {
	const job = await getExport(deps, input);
	if (!job.ok) return job;
	if (job.value.status.kind !== "completed" || !job.value.fileKey)
		return fail({ reason: "not_processable" });
	const bytes = await deps.files.get(job.value.fileKey);
	if (!bytes) return fail({ reason: "not_found" });
	return succeed({
		fileName: job.value.fileName ?? "",
		contentType: contentTypeOf(job.value.format),
		body: bytes,
	});
};
