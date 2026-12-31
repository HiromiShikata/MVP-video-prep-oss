import { describe, expect, it } from "vitest";
import {
	exportDownloadPath,
	exportFailureNotice,
	exportFailureReason,
	exportFileName,
	exportStatusBadge,
	formatExportCreatedAt,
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

describe("exportFileName", () => {
	it.each<{ name: string; fileKey: string | null; expected: string }>([
		{ name: "no file yet shows a dash", fileKey: null, expected: "—" },
		{
			name: "the last part of the key is the name",
			fileKey: "exports/t1/job1.srt",
			expected: "job1.srt",
		},
		{
			name: "a key without a slash is the name",
			fileKey: "job1.csv",
			expected: "job1.csv",
		},
	])("$name", ({ fileKey, expected }) => {
		expect(exportFileName(fileKey)).toBe(expected);
	});
});

describe("formatExportCreatedAt", () => {
	it.each<{ name: string; createdAt: string; expected: string }>([
		{
			name: "shows the UTC date and minute",
			createdAt: "2026-12-31T04:05:59.000Z",
			expected: "2026-12-31 04:05",
		},
		{
			name: "pads a single-digit month and day",
			createdAt: "2027-01-02T23:00:00Z",
			expected: "2027-01-02 23:00",
		},
	])("$name", ({ createdAt, expected }) => {
		expect(formatExportCreatedAt(createdAt)).toBe(expected);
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
