import { AUDIO_CHUNK_SECONDS } from "../../src/domain/usecase/clip/clipConstants";
import type { Clock } from "../../src/domain/usecase/adapter-interface/external/Clock";
import type { TenantUserOrganizationRepository } from "../../src/domain/usecase/adapter-interface/repository/TenantUserOrganizationRepository";
import { FixedClock } from "../../src/domain/usecase/testDoubles";
import type { ClipCandidate } from "../../src/domain/entity/clipCandidate";
import type { ClipCheckRun } from "../../src/domain/entity/clipCandidateCheck";
import type { ClipExportJob } from "../../src/domain/entity/clipExportJob";
import type { ClipSubtitleLine } from "../../src/domain/entity/clipSubtitle";
import type {
	PermissionActor,
	PermissionGrant,
} from "../../src/domain/entity/permissionDecision";
import type {
	PermissionCode,
	PermissionOperation,
	VisibleScope,
} from "../../src/domain/entity/permission";
import type { SourceMedia } from "../../src/domain/entity/sourceMedia";
import type { StyleGuide } from "../../src/domain/entity/styleGuide";
import type { TenantUserOrganization } from "../../src/domain/entity/tenantUserOrganization";
import type { StyleGuideRule } from "../../src/domain/entity/styleGuideRule";
import type { TranscriptSegment } from "../../src/domain/entity/sourceMediaTranscript";
import type { Timestamp } from "../../src/domain/entity/timestamp";
import { fail, succeed, type DomainResult } from "../../src/domain/result";
import type {
	ClipCandidateGenerator,
	ClipCandidateProposal,
} from "../../src/domain/usecase/adapter-interface/external/ClipCandidateGenerator";
import type { ClipJobQueue } from "../../src/domain/usecase/adapter-interface/external/ClipJobQueue";
import type { ExternalServiceError } from "../../src/domain/usecase/adapter-interface/external/ExternalServiceError";
import type { FileStorage } from "../../src/domain/usecase/adapter-interface/external/FileStorage";
import type { SubtitlePositionReader } from "../../src/domain/usecase/adapter-interface/external/SubtitlePositionReader";
import type { TranscriptionService } from "../../src/domain/usecase/adapter-interface/external/TranscriptionService";
import type { ClipCandidateCheckRepository } from "../../src/domain/usecase/adapter-interface/repository/ClipCandidateCheckRepository";
import type { ClipCandidateRepository } from "../../src/domain/usecase/adapter-interface/repository/ClipCandidateRepository";
import type { ClipExportJobRepository } from "../../src/domain/usecase/adapter-interface/repository/ClipExportJobRepository";
import type { ClipGenerationWindowRepository } from "../../src/domain/usecase/adapter-interface/repository/ClipGenerationWindowRepository";
import type {
	ClipSubtitleDraftRepository,
	ClipSubtitleDraftWithLines,
} from "../../src/domain/usecase/adapter-interface/repository/ClipSubtitleDraftRepository";
import type {
	SourceMediaAudioChunk,
	SourceMediaAudioChunkRepository,
} from "../../src/domain/usecase/adapter-interface/repository/SourceMediaAudioChunkRepository";
import type { SourceMediaDataRepository } from "../../src/domain/usecase/adapter-interface/repository/SourceMediaDataRepository";
import type {
	SourceMediaFrame,
	SourceMediaFrameRepository,
} from "../../src/domain/usecase/adapter-interface/repository/SourceMediaFrameRepository";
import type { SourceMediaRepository } from "../../src/domain/usecase/adapter-interface/repository/SourceMediaRepository";
import type { StyleGuideRepository } from "../../src/domain/usecase/adapter-interface/repository/StyleGuideRepository";
import type { TranscriptSegmentRepository } from "../../src/domain/usecase/adapter-interface/repository/TranscriptSegmentRepository";

const countBySourceMedia = (
	rows: readonly { sourceMediaId: string }[],
): ReadonlyMap<string, number> => {
	const counts = new Map<string, number>();
	for (const row of rows) {
		counts.set(row.sourceMediaId, (counts.get(row.sourceMediaId) ?? 0) + 1);
	}
	return counts;
};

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
	const count = Math.ceil(durationSeconds / AUDIO_CHUNK_SECONDS);
	return Array.from({ length: count }, (_value, index) => ({
		tenantId,
		sourceMediaId: mediaId,
		chunkIndex: index,
		fileKey: `tenants/tenant-a/source-media/${mediaId}/audio/${index}.wav`,
		startMs: index * AUDIO_CHUNK_SECONDS * 1000,
		durationMs: Math.min(
			AUDIO_CHUNK_SECONDS * 1000,
			durationSeconds * 1000 - index * AUDIO_CHUNK_SECONDS * 1000,
		),
		status: { kind: "waiting" },
	}));
};

export type ClipFakes = {
	state: {
		queue: { kind: "continue"; tenantId: string; sourceMediaId: string }[];
		files: Map<string, Uint8Array>;
		candidates: Map<string, ClipCandidate & { tenantId: string }>;
		checkRuns: Map<string, ClipCheckRun>;
		media: Map<string, SourceMedia>;
		chunks: Map<string, SourceMediaAudioChunk>;
		frames: Map<string, SourceMediaFrame>;
		segments: Map<string, TranscriptSegment[]>;
		windows: Set<string>;
		drafts: Map<string, ClipSubtitleDraftWithLines>;
		exportJobs: Map<string, ClipExportJob>;
		exportJobCreatedAt: Map<string, Timestamp>;
		styleGuides: Map<string, StyleGuide>;
		rules: Map<string, StyleGuideRule[]>;
		tenantUserOrganizations: TenantUserOrganization[];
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
	tenantUserOrganizations: TenantUserOrganizationRepository;
	clock: Clock;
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
		checkRuns: new Map(),
		media: new Map(),
		chunks: new Map(),
		frames: new Map(),
		segments: new Map(),
		windows: new Set(),
		drafts: new Map(),
		exportJobs: new Map(),
		exportJobCreatedAt: new Map(),
		styleGuides: new Map(),
		rules: new Map(),
		tenantUserOrganizations: [],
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
		countProposedBySourceMedia: (tenant) =>
			Promise.resolve(
				countBySourceMedia(
					[...state.candidates.values()].filter(
						(candidate) =>
							candidate.tenantId === tenant && candidate.status === "proposed",
					),
				),
			),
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
		replaceForClipCandidate: (_tenant, candidateId, run) => {
			state.checkRuns.set(candidateId, run);
			return Promise.resolve();
		},
		findRunByClipCandidate: (_tenant, candidateId) =>
			Promise.resolve(state.checkRuns.get(candidateId) ?? null),
		countFixItemsBySourceMedia: (tenant) =>
			Promise.resolve(
				countBySourceMedia(
					[...state.checkRuns.entries()].flatMap(([candidateId, run]) => {
						const candidate = state.candidates.get(candidateId);
						if (candidate?.tenantId !== tenant) return [];
						return run.items
							.filter((item) => item.check.verdict === "fix")
							.map(() => candidate);
					}),
				),
			),
	};
	const exportJobs: ClipExportJobRepository = {
		save: (job, createdAt) => {
			state.exportJobs.set(job.id, job);
			if (createdAt !== undefined) {
				state.exportJobCreatedAt.set(job.id, createdAt);
			}
			return Promise.resolve();
		},
		findById: (tenant, id) => {
			const job = state.exportJobs.get(id);
			return Promise.resolve(job && job.tenantId === tenant ? job : null);
		},
		findCreatedAt: (tenant, id) => {
			const job = state.exportJobs.get(id);
			const createdAt = state.exportJobCreatedAt.get(id);
			return Promise.resolve(
				job && job.tenantId === tenant && createdAt !== undefined
					? createdAt
					: null,
			);
		},
		findAll: (tenant) =>
			Promise.resolve(
				[...state.exportJobs.values()].filter((job) => job.tenantId === tenant),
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
		head: (fileKey) => {
			const bytes = state.files.get(fileKey);
			return Promise.resolve(
				bytes === undefined ? null : { size: bytes.byteLength },
			);
		},
		openStream: notUsed,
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
	const tenantUserOrganizations: TenantUserOrganizationRepository = {
		save: (row) => {
			state.tenantUserOrganizations.push(row);
			return Promise.resolve();
		},
		findByTenant: (tenantId) =>
			Promise.resolve(
				state.tenantUserOrganizations.filter(
					(row) => row.tenantId === tenantId,
				),
			),
		findByTenantUser: (tenantId, tenantUserId) =>
			Promise.resolve(
				state.tenantUserOrganizations.filter(
					(row) =>
						row.tenantId === tenantId && row.tenantUserId === tenantUserId,
				),
			),
		findByTenantUserIds: (tenantUserIds) =>
			Promise.resolve(
				state.tenantUserOrganizations.filter((row) =>
					tenantUserIds.includes(row.tenantUserId),
				),
			),
		replaceForTenantUser: (tenantId, tenantUserId, rows) => {
			const kept = state.tenantUserOrganizations.filter(
				(row) => row.tenantId !== tenantId || row.tenantUserId !== tenantUserId,
			);
			state.tenantUserOrganizations.splice(
				0,
				state.tenantUserOrganizations.length,
				...kept,
				...rows,
			);
			return Promise.resolve();
		},
	};
	const clock: Clock = new FixedClock("2026-01-01T00:00:00.000Z");
	return {
		state,
		tenantUserOrganizations,
		clock,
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

export class FakeImageReader implements SubtitlePositionReader {
	constructor(private readonly position: string | null) {}
	readSubtitlePosition() {
		return Promise.resolve(
			succeed(this.position as "top" | "middle" | "bottom" | null),
		);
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
