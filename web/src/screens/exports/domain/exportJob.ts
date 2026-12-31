import type { ClipExportFormat } from "../../../../../src/domain/entity/clipExportJob";
import type { ProcessingState } from "../../../../../src/domain/entity/processingState";
import type { Timestamp } from "../../../../../src/domain/entity/timestamp";

/**
 * The notice for a failed export start. A subtitle export with no subtitle lines names
 * the step to do first; any other failure keeps the screen's own message.
 */
export const exportFailureNotice = (
	errorCode: string | undefined,
	fallback: string,
): string =>
	errorCode === "subtitle_lines_missing"
		? "字幕の行がありません。先に字幕を作成してから、もう一度書き出してください。"
		: fallback;

/** The path a completed export file is downloaded from: `GET .../exports/{id}/download`. */
export const exportDownloadPath = (
	tenantId: string,
	exportId: string,
): string =>
	`/api/tenants/${encodeURIComponent(tenantId)}/exports/${encodeURIComponent(exportId)}/download`;

export const exportFormatItems: ReadonlyArray<{
	key: ClipExportFormat;
	label: string;
}> = [
	{ key: "srt", label: "字幕（SRT）" },
	{ key: "csv", label: "切り抜きの表" },
];

export const exportFormatLabel = (format: ClipExportFormat): string =>
	format === "srt" ? "字幕（SRT）" : "切り抜きの表";

export type ExportStatusBadge = {
	tone: "pending" | "success" | "danger";
	label: string;
};

export const exportStatusBadge = (
	status: ProcessingState,
): ExportStatusBadge => {
	switch (status.kind) {
		case "waiting":
			return { tone: "pending", label: "待ち" };
		case "processing":
			return { tone: "pending", label: "処理中" };
		case "completed":
			return { tone: "success", label: "完了" };
		case "failed":
			return { tone: "danger", label: "失敗" };
	}
};

/** The reason a job failed, or null when it did not fail. */
export const exportFailureReason = (status: ProcessingState): string | null =>
	status.kind === "failed" ? status.reason : null;

/** The last part of the stored file key, or a dash while there is no file. */
export const exportFileName = (fileKey: string | null): string =>
	fileKey === null ? "—" : (fileKey.split("/").pop() ?? fileKey);

/** A time in UTC as `YYYY-MM-DD HH:mm`. */
export const formatExportCreatedAt = (createdAt: Timestamp): string => {
	const date = new Date(createdAt);
	const pad = (value: number): string => String(value).padStart(2, "0");
	return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
};

/** Adds or removes one candidate from the selection, keeping the order it was picked. */
export const toggleExportCandidate = (
	selectedIds: ReadonlyArray<string>,
	candidateId: string,
): ReadonlyArray<string> =>
	selectedIds.includes(candidateId)
		? selectedIds.filter((id) => id !== candidateId)
		: [...selectedIds, candidateId];
