import type { ClipCandidate } from "../../../../../src/domain/entity/clipCandidate";
import type {
	ClipExportFormat,
	ClipExportJob,
} from "../../../../../src/domain/entity/clipExportJob";
import type { Timestamp } from "../../../../../src/domain/entity/timestamp";

export type ExportCandidate = Pick<
	ClipCandidate,
	"id" | "title" | "startSeconds" | "endSeconds"
>;

export type ExportHistoryItem = ClipExportJob & {
	createdAt: Timestamp;
	clipCandidateIds: ReadonlyArray<string>;
	fileName: string;
};

export type ExportsResponse = {
	adoptedCandidates: ReadonlyArray<ExportCandidate>;
	history: ReadonlyArray<ExportHistoryItem>;
};

export type ExportCreateRequest = {
	format: ClipExportFormat;
	clipCandidateIds: ReadonlyArray<string>;
};
