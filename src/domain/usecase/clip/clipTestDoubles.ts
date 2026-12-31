import type { ClipCandidate } from "../../entity/clipCandidate";
import type { ClipCandidateCheck } from "../../entity/clipCandidateCheck";
import type { ClipExportJob } from "../../entity/clipExportJob";
import type { ClipSubtitleLine } from "../../entity/clipSubtitle";
import type {
	PermissionActor,
	PermissionGrant,
} from "../../entity/permissionDecision";
import type {
	PermissionCode,
	PermissionOperation,
	VisibleScope,
} from "../../entity/permission";
import type { SourceMedia } from "../../entity/sourceMedia";
import type { StyleGuide } from "../../entity/styleGuide";
import type { StyleGuideRule } from "../../entity/styleGuideRule";
import type { TranscriptSegment } from "../../entity/sourceMediaTranscript";
import { fail, succeed, type DomainResult } from "../../result";
import type {
	ClipCandidateGenerator,
	ClipCandidateProposal,
} from "../adapter-interface/external/ClipCandidateGenerator";
import type { ClipJobQueue } from "../adapter-interface/external/ClipJobQueue";
import type { ExternalServiceError } from "../adapter-interface/external/ExternalServiceError";
import type { FileStorage } from "../adapter-interface/external/FileStorage";
import type { ImageReader } from "../adapter-interface/external/ImageReader";
import type { TranscriptionService } from "../adapter-interface/external/TranscriptionService";
import type { ClipCandidateCheckRepository } from "../adapter-interface/repository/ClipCandidateCheckRepository";
import type { ClipCandidateRepository } from "../adapter-interface/repository/ClipCandidateRepository";
import type { ClipExportJobRepository } from "../adapter-interface/repository/ClipExportJobRepository";
import type { ClipGenerationWindowRepository } from "../adapter-interface/repository/ClipGenerationWindowRepository";
import type {
	ClipSubtitleDraftRepository,
	ClipSubtitleDraftWithLines,
} from "../adapter-interface/repository/ClipSubtitleDraftRepository";
import type {
	SourceMediaAudioChunk,
	SourceMediaAudioChunkRepository,
} from "../adapter-interface/repository/SourceMediaAudioChunkRepository";
import type { SourceMediaDataRepository } from "../adapter-interface/repository/SourceMediaDataRepository";
import type {
	SourceMediaFrame,
	SourceMediaFrameRepository,
} from "../adapter-interface/repository/SourceMediaFrameRepository";
import type { SourceMediaRepository } from "../adapter-interface/repository/SourceMediaRepository";
import type { StyleGuideRepository } from "../adapter-interface/repository/StyleGuideRepository";
import type { TranscriptSegmentRepository } from "../adapter-interface/repository/TranscriptSegmentRepository";

export const tenantId = "tenant-a";
export const ownerUserId = "user-a";

export const grantFor = (
	permissionCode: PermissionCode,
	operations: readonly PermissionOperation[],
	visibleScope: VisibleScope = "tenant",
): PermissionGrant => ({
	roleKind: "custom",
	permissionCode,
	operations,
	visibleScope,
	roleOrganizationIds: [],
});

export const actorWith = (
	grants: readonly PermissionGrant[],
	tenantUserId = ownerUserId,
): PermissionActor => ({
	isSuperAdmin: false,
	tenantId,
	tenantUserId,
	tenantUserStatus: "active",
	grants,
});

export const fullClipActor = (tenantUserId = ownerUserId): PermissionActor =>
	actorWith(
		[
			grantFor("media", ["view", "register", "delete"]),
			grantFor("clip_subtitle", ["view", "edit", "check"]),
			grantFor("export", ["view", "execute"]),
		],
		tenantUserId,
	);

export const mediaFixture = (
	overrides: Partial<SourceMedia> = {},
): SourceMedia => ({
	id: "media-a",
	tenantId,
	name: "Recording",
	fileKey: "tenants/tenant-a/source-media/media-a/original",
	durationSeconds: 900,
	processingState: { kind: "waiting" },
	rightsConfirmedAt: "2026-01-01T00:00:00.000Z",
	registeredByTenantUserId: ownerUserId,
	registeredAt: "2026-01-01T00:00:00.000Z",
	retentionExpiresAt: "2026-02-01T00:00:00.000Z",
	...overrides,
});

export const candidateFixture = (
	overrides: Partial<ClipCandidate> = {},
): ClipCandidate => ({
	id: "candidate-a",
	sourceMediaId: "media-a",
	startSeconds: 10,
	endSeconds: 40,
	title: "Opening",
	reason: "Clear statement",
	status: "proposed",
	...overrides,
});

export const completeChunks = (
	mediaId: string,
	durationSeconds: number,
): SourceMediaAudioChunk[] => {
	const count = Math.ceil(durationSeconds / 300);
	return Array.from({ length: count }, (_value, index) => ({
		tenantId,
		sourceMediaId: mediaId,
		chunkIndex: index,
		fileKey: `tenants/tenant-a/source-media/${mediaId}/audio/${index}.wav`,
		startMs: index * 300_000,
		durationMs: Math.min(300_000, durationSeconds * 1000 - index * 300_000),
		status: { kind: "waiting" },
	}));
};

export type ClipFakes = {
	state: {
		queue: { kind: "continue"; tenantId: string; sourceMediaId: string }[];
		files: Map<string, Uint8Array>;
		candidates: Map<string, ClipCandidate & { tenantId: string }>;
		checks: ClipCandidateCheck[];
		media: Map<string, SourceMedia>;
		chunks: Map<string, SourceMediaAudioChunk>;
		frames: Map<string, SourceMediaFrame>;
		segments: Map<string, TranscriptSegment[]>;
		windows: Set<string>;
		drafts: Map<string, ClipSubtitleDraftWithLines>;
		exportJobs: Map<string, ClipExportJob>;
		styleGuides: Map<string, StyleGuide>;
		rules: Map<string, StyleGuideRule[]>;
	};
	sourceMedia: SourceMediaRepository;
	audioChunks: SourceMediaAudioChunkRepository;
	frames: SourceMediaFrameRepository;
	transcriptSegments: TranscriptSegmentRepository;
	generationWindows: ClipGenerationWindowRepository;
	clipCandidates: ClipCandidateRepository;
	subtitleDrafts: ClipSubtitleDraftRepository;
	checks: ClipCandidateCheckRepository;
	exportJobs: ClipExportJobRepository;
	mediaData: SourceMediaDataRepository;
	styleGuides: Pick<StyleGuideRepository, "findById" | "findRules">;
	files: FileStorage;
	queue: ClipJobQueue;
};

const notUsed = (): Promise<never> =>
	Promise.reject(new Error("not used by this test"));

export const createClipFakes = (): ClipFakes => {
	const state: ClipFakes["state"] = {
		queue: [],
		files: new Map(),
		candidates: new Map(),
		checks: [],
		media: new Map(),
		chunks: new Map(),
		frames: new Map(),
		segments: new Map(),
		windows: new Set(),
		drafts: new Map(),
		exportJobs: new Map(),
		styleGuides: new Map(),
		rules: new Map(),
	};
	const sourceMedia: SourceMediaRepository = {
		findById: (tenant, id) => {
			const value = state.media.get(id);
			return Promise.resolve(value && value.tenantId === tenant ? value : null);
		},
		findExpired: (now) =>
			Promise.resolve(
				[...state.media.values()].filter(
					(item) => item.retentionExpiresAt <= now,
				),
			),
		findAll: (tenant) =>
			Promise.resolve(
				[...state.media.values()].filter((item) => item.tenantId === tenant),
			),
		save: (value) => {
			state.media.set(value.id, value);
			return Promise.resolve();
		},
		delete: (id) => {
			state.media.delete(id);
			return Promise.resolve();
		},
		findUploadSession: () => Promise.resolve(null),
		saveUploadSession: () => Promise.resolve(),
		deleteUploadSession: () => Promise.resolve(),
	};
	const chunkKey = (mediaId: string, index: number) => `${mediaId}/${index}`;
	const audioChunks: SourceMediaAudioChunkRepository = {
		save: (chunk) => {
			state.chunks.set(chunkKey(chunk.sourceMediaId, chunk.chunkIndex), chunk);
			return Promise.resolve();
		},
		findAll: (tenant, mediaId) =>
			Promise.resolve(
				[...state.chunks.values()]
					.filter(
						(chunk) =>
							chunk.tenantId === tenant && chunk.sourceMediaId === mediaId,
					)
					.sort((a, b) => a.chunkIndex - b.chunkIndex),
			),
	};
	const frames: SourceMediaFrameRepository = {
		save: (frame) => {
			state.frames.set(`${frame.sourceMediaId}/${frame.atSeconds}`, frame);
			return Promise.resolve();
		},
		findAll: (tenant, mediaId) =>
			Promise.resolve(
				[...state.frames.values()]
					.filter(
						(frame) =>
							frame.tenantId === tenant && frame.sourceMediaId === mediaId,
					)
					.sort((a, b) => a.atSeconds - b.atSeconds),
			),
	};
	const transcriptSegments: TranscriptSegmentRepository = {
		replaceChunk: (_tenant, mediaId, chunkIndex, segments) => {
			state.segments.set(chunkKey(mediaId, chunkIndex), [...segments]);
			return Promise.resolve();
		},
		findAll: (_tenant, mediaId) =>
			Promise.resolve(
				[...state.segments.entries()]
					.filter(([key]) => key.startsWith(`${mediaId}/`))
					.sort(([a], [b]) => Number(a.split("/")[1]) - Number(b.split("/")[1]))
					.flatMap(([, value]) => value),
			),
	};
	const generationWindows: ClipGenerationWindowRepository = {
		markDone: (_tenant, mediaId, windowIndex) => {
			state.windows.add(`${mediaId}/${windowIndex}`);
			return Promise.resolve();
		},
		findDoneIndexes: (_tenant, mediaId) =>
			Promise.resolve(
				[...state.windows]
					.filter((key) => key.startsWith(`${mediaId}/`))
					.map((key) => Number(key.split("/")[1])),
			),
	};
	const clipCandidates: ClipCandidateRepository = {
		findById: (tenant, id) => {
			const value = state.candidates.get(id);
			return Promise.resolve(
				value && value.tenantId === tenant ? stripTenant(value) : null,
			);
		},
		findBySourceMedia: (tenant, mediaId) =>
			Promise.resolve(
				[...state.candidates.values()]
					.filter(
						(candidate) =>
							candidate.tenantId === tenant &&
							candidate.sourceMediaId === mediaId,
					)
					.map(stripTenant),
			),
		insertIfAbsent: (tenant, candidate) => {
			if (state.candidates.has(candidate.id)) {
				return Promise.resolve(false);
			}
			state.candidates.set(candidate.id, { ...candidate, tenantId: tenant });
			return Promise.resolve(true);
		},
		save: (tenant, candidate) => {
			state.candidates.set(candidate.id, { ...candidate, tenantId: tenant });
			return Promise.resolve();
		},
	};
	const subtitleDrafts: ClipSubtitleDraftRepository = {
		findByClipCandidate: (tenant, candidateId) => {
			const stored = state.drafts.get(candidateId);
			return Promise.resolve(
				stored && stored.tenantId === tenant ? stored : null,
			);
		},
		save: (value) => {
			state.drafts.set(value.draft.clipCandidateId, value);
			return Promise.resolve();
		},
	};
	const checks: ClipCandidateCheckRepository = {
		replaceForStyleGuide: (_tenant, candidateId, styleGuideId, next) => {
			state.checks = state.checks
				.filter(
					(check) =>
						!(
							check.clipCandidateId === candidateId &&
							check.styleGuideId === styleGuideId
						),
				)
				.concat(next);
			return Promise.resolve();
		},
		findByClipCandidate: (_tenant, candidateId) =>
			Promise.resolve(
				state.checks.filter((check) => check.clipCandidateId === candidateId),
			),
	};
	const exportJobs: ClipExportJobRepository = {
		save: (job) => {
			state.exportJobs.set(job.id, job);
			return Promise.resolve();
		},
		findById: (tenantId, id) =>
			Promise.resolve(
				[...state.exportJobs.values()].find(
					(job) => job.tenantId === tenantId && job.id === id,
				) ?? null,
			),
		findAll: (tenantId) =>
			Promise.resolve(
				[...state.exportJobs.values()].filter(
					(job) => job.tenantId === tenantId,
				),
			),
	};
	const mediaData: SourceMediaDataRepository = {
		listStoredFileKeys: (_tenant, mediaId) =>
			Promise.resolve(
				[...state.chunks.values()]
					.filter((chunk) => chunk.sourceMediaId === mediaId)
					.map((chunk) => chunk.fileKey),
			),
		deleteStoredRows: (_tenant, mediaId) => {
			for (const key of [...state.chunks.keys()]) {
				if (key.startsWith(`${mediaId}/`)) {
					state.chunks.delete(key);
				}
			}
			return Promise.resolve();
		},
	};
	const styleGuides: ClipFakes["styleGuides"] = {
		findById: (tenant, id) => {
			const guide = state.styleGuides.get(id);
			return Promise.resolve(guide && guide.tenantId === tenant ? guide : null);
		},
		findRules: (guideId) => Promise.resolve(state.rules.get(guideId) ?? []),
	};
	const files: FileStorage = {
		put: (fileKey, bytes) => {
			state.files.set(fileKey, bytes);
			return Promise.resolve();
		},
		get: (fileKey) => Promise.resolve(state.files.get(fileKey) ?? null),
		delete: (fileKey) => {
			state.files.delete(fileKey);
			return Promise.resolve();
		},
		createMultipartUpload: notUsed,
		uploadPart: notUsed,
		completeMultipartUpload: notUsed,
		abortMultipartUpload: notUsed,
	};
	const queue: ClipJobQueue = {
		send: (message) => {
			state.queue.push(message);
			return Promise.resolve();
		},
	};
	return {
		state,
		sourceMedia,
		audioChunks,
		frames,
		transcriptSegments,
		generationWindows,
		clipCandidates,
		subtitleDrafts,
		checks,
		exportJobs,
		mediaData,
		styleGuides,
		files,
		queue,
	};
};

const stripTenant = (
	value: ClipCandidate & { tenantId: string },
): ClipCandidate => {
	const { tenantId: _tenant, ...candidate } = value;
	return candidate;
};

export const failingExternal = (
	reason: ExternalServiceError["reason"],
): DomainResult<never, ExternalServiceError> => fail({ reason });

export class FakeTranscription implements TranscriptionService {
	calls: string[] = [];
	constructor(
		private readonly respond: (
			fileKey: string,
		) => DomainResult<readonly TranscriptSegment[], ExternalServiceError>,
	) {}
	transcribe(input: { sourceMediaId: string; fileKey: string }) {
		this.calls.push(input.fileKey);
		return Promise.resolve(this.respond(input.fileKey));
	}
}

export class FakeCandidateGenerator implements ClipCandidateGenerator {
	calls = 0;
	constructor(
		private readonly respond: () => DomainResult<
			readonly ClipCandidateProposal[],
			ExternalServiceError
		>,
	) {}
	generate() {
		this.calls += 1;
		return Promise.resolve(this.respond());
	}
}

export class FakeImageReader implements ImageReader {
	constructor(private readonly position: string | null) {}
	readSubtitlePosition() {
		return Promise.resolve(
			succeed(this.position as "top" | "middle" | "bottom" | null),
		);
	}
	readObservation() {
		return Promise.resolve(fail({ reason: "service_failed" as const }));
	}
}

export const okSegments = (
	...items: [number, number, string][]
): DomainResult<readonly TranscriptSegment[], ExternalServiceError> =>
	succeed(items.map(([startMs, endMs, text]) => ({ startMs, endMs, text })));

export const subtitleLines = (
	...items: [number, number, string][]
): ClipSubtitleLine[] =>
	items.map(([startMs, endMs, text], index) => ({
		id: `line-${index + 1}`,
		subtitleDraftId: "draft",
		startMs,
		endMs,
		text,
	}));
