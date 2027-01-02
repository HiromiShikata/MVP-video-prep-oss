import type { ClipExportFormat } from "../../../../../src/domain/entity/clipExportJob";
import type { ProcessingState } from "../../../../../src/domain/entity/processingState";
import { processingFailureReason } from "../../../domain/processingFailure";

export const exportFailureNotice = (
	errorCode: string | undefined,
	fallback: string,
): string =>
	errorCode === "subtitle_lines_missing"
		? "字幕の行がありません。先に字幕を作成してから、もう一度書き出してください。"
		: fallback;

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

export const exportFailureReason = (status: ProcessingState): string | null =>
	status.kind === "failed" && status.reasonCode === undefined
		? status.reason
		: processingFailureReason(status);

export const toggleExportCandidate = (
	selectedIds: ReadonlyArray<string>,
	candidateId: string,
): ReadonlyArray<string> =>
	selectedIds.includes(candidateId)
		? selectedIds.filter((id) => id !== candidateId)
		: [...selectedIds, candidateId];
