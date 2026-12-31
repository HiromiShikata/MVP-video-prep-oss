import type {
	ProcessingFailureCode,
	ProcessingState,
} from "../../../src/domain/entity/processingState";

const messages: Record<ProcessingFailureCode, string> = {
	stale: "処理が古くなって失敗しました。再実行できます。",
	job_failed: "処理に失敗しました。再実行できます。",
	usage_limit: "利用上限に達して失敗しました。再実行できます。",
	service_failed: "AI サービスで処理に失敗しました。再実行できます。",
	invalid_transcription: "文字起こしが不正で失敗しました。再実行できます。",
	audio_incomplete: "音声が不完全で失敗しました。再実行できます。",
	export_storage_failed:
		"書き出しファイルの保存に失敗しました。再実行できます。",
	unknown: "処理に失敗しました。再実行できます。",
};

export const processingFailureReason = (
	state: ProcessingState,
): string | null =>
	state.kind === "failed"
		? (messages[state.reasonCode ?? "unknown"] ?? messages.unknown)
		: null;
