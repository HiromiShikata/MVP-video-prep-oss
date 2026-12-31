import type { ClipCandidate } from "../../../../../src/domain/entity/clipCandidate";
import type {
	ClipExportFormat,
	ClipExportJob,
} from "../../../../../src/domain/entity/clipExportJob";
import type { Timestamp } from "../../../../../src/domain/entity/timestamp";

/** An adopted candidate that can be included in an export. */
export type ExportCandidate = Pick<
	ClipCandidate,
	"id" | "title" | "startSeconds" | "endSeconds"
>;

/** One export job as the history shows it. */
export type ExportHistoryItem = ClipExportJob & {
	createdAt: Timestamp;
	/** The candidates the job exported, so that a failed job can run again. */
	clipCandidateIds: ReadonlyArray<string>;
	/** The download's file name, such as the first candidate's title and `.srt`. */
	fileName: string;
};

/** `GET /api/tenants/{tenantId}/exports`. */
export type ExportsResponse = {
	adoptedCandidates: ReadonlyArray<ExportCandidate>;
	history: ReadonlyArray<ExportHistoryItem>;
};

/** Body of `POST /api/tenants/{tenantId}/exports`. */
export type ExportCreateRequest = {
	format: ClipExportFormat;
	clipCandidateIds: ReadonlyArray<string>;
};
