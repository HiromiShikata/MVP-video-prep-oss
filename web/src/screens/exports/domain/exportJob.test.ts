import { describe, expect, it } from "vitest";
import {
	exportDownloadPath,
	exportFailureNotice,
	exportFailureReason,
	exportStatusBadge,
	toggleExportCandidate,
} from "./exportJob";

describe("exportStatusBadge", () => {
	it.each<{
		name: string;
		status: Parameters<typeof exportStatusBadge>[0];
		tone: string;
		label: string;
	}>([
		{
			name: "waiting",
			status: { kind: "waiting" },
			tone: "pending",
			label: "待ち",
		},
		{
			name: "processing",
			status: { kind: "processing" },
			tone: "pending",
			label: "処理中",
		},
		{
			name: "completed",
			status: { kind: "completed" },
			tone: "success",
			label: "完了",
		},
		{
			name: "failed",
			status: { kind: "failed", reason: "Example reason" },
			tone: "danger",
			label: "失敗",
		},
	])("$name shows $label", ({ status, tone, label }) => {
		expect(exportStatusBadge(status)).toEqual({ tone, label });
	});
});

describe("exportFailureReason", () => {
	it.each([
		["stale", "処理が古くなって失敗しました。再実行できます。"],
		["job_failed", "処理に失敗しました。再実行できます。"],
		["usage_limit", "利用上限に達して失敗しました。再実行できます。"],
		["service_failed", "AI サービスで処理に失敗しました。再実行できます。"],
		[
			"invalid_transcription",
			"文字起こしが不正で失敗しました。再実行できます。",
		],
		["audio_incomplete", "音声が不完全で失敗しました。再実行できます。"],
		[
			"export_storage_failed",
			"書き出しファイルの保存に失敗しました。再実行できます。",
		],
		["unknown", "処理に失敗しました。再実行できます。"],
		["not-a-code", "処理に失敗しました。再実行できます。"],
	] as const)("maps $0 to Japanese", (code, expected) => {
		expect(
			exportFailureReason({
				kind: "failed",
				reason: "old English reason",
				reasonCode: code,
			} as never),
		).toBe(expected);
	});
	it.each<{
		name: string;
		status: Parameters<typeof exportFailureReason>[0];
		reason: string | null;
	}>([
		{
			name: "a failed job keeps its reason",
			status: { kind: "failed", reason: "Example reason" },
			reason: "Example reason",
		},
		{
			name: "a completed job has no reason",
			status: { kind: "completed" },
			reason: null,
		},
	])("$name", ({ status, reason }) => {
		expect(exportFailureReason(status)).toBe(reason);
	});
});

describe("toggleExportCandidate", () => {
	it.each<{
		name: string;
		selected: ReadonlyArray<string>;
		id: string;
		expected: ReadonlyArray<string>;
	}>([
		{
			name: "adds an unselected candidate at the end",
			selected: ["a"],
			id: "b",
			expected: ["a", "b"],
		},
		{
			name: "removes a selected candidate",
			selected: ["a", "b"],
			id: "a",
			expected: ["b"],
		},
	])("$name", ({ selected, id, expected }) => {
		expect(toggleExportCandidate(selected, id)).toEqual(expected);
	});
});

describe("exportDownloadPath", () => {
	it("points at the download of one export of the tenant", () => {
		expect(exportDownloadPath("tenant-a", "export-1")).toBe(
			"/api/tenants/tenant-a/exports/export-1/download",
		);
	});
});

describe("exportFailureNotice", () => {
	it.each([
		{
			code: "subtitle_lines_missing",
			expected:
				"字幕の行がありません。先に字幕を作成してから、もう一度書き出してください。",
		},
		{ code: "service_failed", expected: "Example fallback" },
		{ code: undefined, expected: "Example fallback" },
	])("names the missing step for $code", ({ code, expected }) => {
		expect(exportFailureNotice(code, "Example fallback")).toBe(expected);
	});
});
