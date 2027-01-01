import type { ClipExportJob } from "../../entity/clipExportJob";
import {
	buildClipTableCsv,
	buildSubtitleSrt,
} from "../../entity/clipExportJob";
import type { SubtitleLineInput } from "../../entity/clipSubtitle";
import type { ClipCandidate } from "../../entity/clipCandidate";
import type { PermissionActor } from "../../entity/permissionDecision";
import type { SourceMedia } from "../../entity/sourceMedia";
import { fail, succeed, type DomainResult } from "../../result";
import type { ClipCandidateRepository } from "../adapter-interface/repository/ClipCandidateRepository";
import type { ClipExportJobRepository } from "../adapter-interface/repository/ClipExportJobRepository";
import type { ClipSubtitleDraftRepository } from "../adapter-interface/repository/ClipSubtitleDraftRepository";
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
	clipCandidates: ClipCandidateRepository;
	subtitleDrafts: ClipSubtitleDraftRepository;
	exportJobs: ClipExportJobRepository;
	files: FileStorage;
	tenantUserOrganizations: MediaOrganizationDependencies["tenantUserOrganizations"];
};

export type ExportClipFileInput =
	| { format: "srt"; clipCandidateIds: readonly string[] }
	| { format: "csv"; sourceMediaId: string };

export type ExportedFile = {
	fileName: string;
	contentType: string;
	body: Uint8Array;
};

type ExportContext = { actor: PermissionActor; tenantId: string };

const contentTypeOf = (format: ClipExportJob["format"]): string =>
	format === "srt"
		? "application/x-subrip; charset=utf-8"
		: "text/csv; charset=utf-8";

const mediaAllowed = (
	context: ExportContext,
	media: SourceMedia,
	operation: "view" | "execute",
	organizationIds: readonly string[],
): boolean =>
	permitMediaAccess({
		actor: context.actor,
		tenantId: context.tenantId,
		permissionCode: "export",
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

const srtFor = (
	lines: readonly SubtitleLineInput[],
): DomainResult<string, ClipUseCaseError> => {
	const built = buildSubtitleSrt(lines);
	return built.ok
		? succeed(built.value)
		: fail({ reason: "invalid_input", detail: "subtitle_lines" });
};

const resolveTarget = async (
	deps: ExportClipFileDependencies,
	tenantId: string,
	request: ExportClipFileInput,
): Promise<
	DomainResult<
		{ media: SourceMedia; clipCandidateIds: readonly string[] },
		ClipUseCaseError
	>
> => {
	if (request.format === "srt") {
		const candidates: ClipCandidate[] = [];
		for (const clipCandidateId of request.clipCandidateIds) {
			const candidate = await deps.clipCandidates.findById(
				tenantId,
				clipCandidateId,
			);
			if (!candidate) {
				return fail({ reason: "not_found" });
			}
			candidates.push(candidate);
		}
		const [first] = candidates;
		if (!first) {
			return fail({ reason: "invalid_input", detail: "clip_candidate_ids" });
		}
		if (
			candidates.some(
				(candidate) => candidate.sourceMediaId !== first.sourceMediaId,
			)
		) {
			return fail({ reason: "invalid_input", detail: "clip_candidate_ids" });
		}
		const media = await deps.sourceMedia.findById(
			tenantId,
			first.sourceMediaId,
		);
		return media
			? succeed({
					media,
					clipCandidateIds: candidates.map((candidate) => candidate.id),
				})
			: fail({ reason: "not_found" });
	}
	const media = await deps.sourceMedia.findById(
		tenantId,
		request.sourceMediaId,
	);
	return media
		? succeed({ media, clipCandidateIds: [] })
		: fail({ reason: "not_found" });
};

const buildExportContent = async (
	deps: ExportClipFileDependencies,
	job: ClipExportJob,
): Promise<DomainResult<string, ClipUseCaseError>> => {
	if (job.format === "srt") {
		const lines: SubtitleLineInput[] = [];
		let offsetMs = 0;
		for (const clipCandidateId of job.clipCandidateIds) {
			const candidate = await deps.clipCandidates.findById(
				job.tenantId,
				clipCandidateId,
			);
			if (!candidate) {
				return fail({ reason: "not_found" });
			}
			if (candidate.status !== "adopted") {
				return fail({ reason: "candidate_not_adopted" });
			}
			const stored = await deps.subtitleDrafts.findByClipCandidate(
				job.tenantId,
				candidate.id,
			);
			const clipLines = stored?.lines ?? [];
			if (clipLines.length === 0) {
				return fail({ reason: "subtitle_lines_missing" });
			}
			for (const line of clipLines) {
				lines.push({
					startMs: offsetMs + line.startMs,
					endMs: offsetMs + line.endMs,
					text: line.text,
				});
			}
			offsetMs += (candidate.endSeconds - candidate.startSeconds) * 1000;
		}
		return srtFor(lines);
	}
	const adopted = (
		await deps.clipCandidates.findBySourceMedia(job.tenantId, job.sourceMediaId)
	)
		.filter((candidate) => candidate.status === "adopted")
		.sort((a, b) => a.startSeconds - b.startSeconds);
	return succeed(buildCsv(adopted));
};

const storeExport = async (
	deps: ExportClipFileDependencies,
	job: ClipExportJob,
	body: string,
): Promise<ClipExportJob> => {
	const fileKey = `tenants/${job.tenantId}/exports/${job.id}.${job.format}`;
	try {
		await deps.files.put(fileKey, new TextEncoder().encode(body));
		const completed: ClipExportJob = {
			...job,
			status: { kind: "completed" },
			fileKey,
		};
		await deps.exportJobs.save(completed);
		return completed;
	} catch (error) {
		const failed: ClipExportJob = {
			...job,
			status: {
				kind: "failed",
				reason: "Export file could not be stored. Run the export again.",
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

export const requestExport = async (
	deps: ExportClipFileDependencies,
	input: ExportContext & { exportJobId: string; request: ExportClipFileInput },
): Promise<DomainResult<ClipExportJob, ClipUseCaseError>> => {
	const target = await resolveTarget(deps, input.tenantId, input.request);
	if (!target.ok) {
		return target;
	}
	const { media, clipCandidateIds } = target.value;
	if (
		!mediaAllowed(
			input,
			media,
			"execute",
			await organizationIdsOfMedia(deps, media),
		)
	) {
		return fail({ reason: "forbidden" });
	}
	const job: ClipExportJob = {
		id: input.exportJobId,
		tenantId: input.tenantId,
		sourceMediaId: media.id,
		clipCandidateIds,
		format: input.request.format,
		status: { kind: "processing" },
		fileKey: null,
	};
	const content = await buildExportContent(deps, job);
	if (!content.ok) {
		return content;
	}
	await deps.exportJobs.save(job);
	return succeed(await storeExport(deps, job, content.value));
};

export const runExport = async (
	deps: ExportClipFileDependencies,
	input: ExportContext & { exportJobId: string },
): Promise<DomainResult<ClipExportJob, ClipUseCaseError>> => {
	const job = await deps.exportJobs.findById(input.tenantId, input.exportJobId);
	if (!job) {
		return fail({ reason: "not_found" });
	}
	const media = await deps.sourceMedia.findById(
		input.tenantId,
		job.sourceMediaId,
	);
	if (!media) {
		return fail({ reason: "not_found" });
	}
	if (
		!mediaAllowed(
			input,
			media,
			"execute",
			await organizationIdsOfMedia(deps, media),
		)
	) {
		return fail({ reason: "forbidden" });
	}
	if (job.status.kind !== "failed") {
		return fail({ reason: "already_in_status" });
	}
	const processing: ClipExportJob = { ...job, status: { kind: "processing" } };
	const content = await buildExportContent(deps, processing);
	if (!content.ok) {
		return content;
	}
	await deps.exportJobs.save(processing);
	return succeed(await storeExport(deps, processing, content.value));
};

export const listExports = async (
	deps: ExportClipFileDependencies,
	input: ExportContext,
): Promise<DomainResult<readonly ClipExportJob[], ClipUseCaseError>> => {
	const jobs = await deps.exportJobs.findAll(input.tenantId);
	const allMedia = await deps.sourceMedia.findAll(input.tenantId);
	const organizations = await organizationIdsOfMediaRegistrants(deps, allMedia);
	const visible: ClipExportJob[] = [];
	for (const job of jobs) {
		const media = allMedia.find((item) => item.id === job.sourceMediaId);
		if (
			media &&
			mediaAllowed(
				input,
				media,
				"view",
				mediaOrganizationIds(organizations, media),
			)
		) {
			visible.push(job);
		}
	}
	return succeed(visible);
};

export const listAdoptedClipCandidates = async (
	deps: ExportClipFileDependencies,
	input: ExportContext,
): Promise<DomainResult<readonly ClipCandidate[], ClipUseCaseError>> => {
	const allMedia = await deps.sourceMedia.findAll(input.tenantId);
	const organizations = await organizationIdsOfMediaRegistrants(deps, allMedia);
	const adopted: ClipCandidate[] = [];
	for (const media of allMedia) {
		if (
			!mediaAllowed(
				input,
				media,
				"view",
				mediaOrganizationIds(organizations, media),
			)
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
	if (!job) {
		return fail({ reason: "not_found" });
	}
	const media = await deps.sourceMedia.findById(
		input.tenantId,
		job.sourceMediaId,
	);
	if (!media) {
		return fail({ reason: "not_found" });
	}
	return mediaAllowed(
		input,
		media,
		"view",
		await organizationIdsOfMedia(deps, media),
	)
		? succeed(job)
		: fail({ reason: "forbidden" });
};

export const downloadExport = async (
	deps: ExportClipFileDependencies,
	input: ExportContext & { exportJobId: string },
): Promise<DomainResult<ExportedFile, ClipUseCaseError>> => {
	const job = await getExport(deps, input);
	if (!job.ok) {
		return job;
	}
	if (job.value.status.kind !== "completed" || !job.value.fileKey) {
		return fail({ reason: "not_processable" });
	}
	const bytes = await deps.files.get(job.value.fileKey);
	if (!bytes) {
		return fail({ reason: "not_found" });
	}
	return succeed({
		fileName: `${job.value.id}.${job.value.format}`,
		contentType: contentTypeOf(job.value.format),
		body: bytes,
	});
};
