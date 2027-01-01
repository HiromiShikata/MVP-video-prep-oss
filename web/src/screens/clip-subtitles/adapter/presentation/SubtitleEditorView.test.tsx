import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ClipSubtitlesResponse } from "../../domain/api";
import { toEditableSubtitleLines } from "../../domain/subtitleLineEdit";
import {
	SubtitleEditorView,
	type SubtitleEditorViewProps,
} from "./SubtitleEditorView";

const clipCandidate = {
	id: "c1",
	sourceMediaId: "m1",
	startSeconds: 120,
	endSeconds: 180,
	title: "Example title",
	reason: "Example reason",
	status: "adopted" as const,
};

const withDraft: ClipSubtitlesResponse = {
	clipCandidate,
	draft: { id: "d1", clipCandidateId: "c1", status: "draft" },
	lines: [
		{
			id: "l1",
			subtitleDraftId: "d1",
			startMs: 1500,
			endMs: 2500,
			text: "Example line",
		},
	],
};

const baseProps: SubtitleEditorViewProps = {
	canEdit: true,
	state: { status: "loaded", data: withDraft },
	lines: toEditableSubtitleLines(withDraft.lines),
	lineErrors: {},
	notice: null,
	isBusy: false,
	breadcrumbs: [{ label: "字幕の編集" }],
	onRetry: () => {},
	onCreateDraft: () => {},
	onSave: () => {},
	onLineChange: () => {},
	onAddLine: () => {},
	onRemoveLine: () => {},
	sourceMediaUrl: "/api/tenants/t1/source-media/m1/content",
	playback: null,
	cues: [],
	subtitlePosition: "bottom",
	onPlayLine: () => {},
};

describe("SubtitleEditorView", () => {
	it.each<{
		name: string;
		props: Partial<SubtitleEditorViewProps>;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "with a draft: shows each line's times and text, and the save action",
			props: {},
			contains: [
				'aria-label="1行目の開始"',
				'value="00:00:01,500"',
				'value="00:00:02,500"',
				"Example line",
				">保存<",
				"行を追加",
				'aria-label="字幕の元の動画"',
			],
			absent: ["字幕がありません", "下書きを作成", 'role="alert"'],
		},
		{
			name: "without a draft: shows the empty state and the create action",
			props: {
				state: {
					status: "loaded",
					data: { ...withDraft, draft: null, lines: [] },
				},
				lines: [],
			},
			contains: ["字幕がありません", "下書きを作成"],
			absent: ['aria-label="1行目の開始"', "行を追加", ">保存<"],
		},
		{
			name: "a line error is shown under its line",
			props: {
				lineErrors: { 0: "終了は開始より後にします。" },
				notice: "保存できない行があります。",
			},
			contains: [
				"終了は開始より後にします。",
				'role="alert"',
				"保存できない行があります。",
			],
			absent: [],
		},
		{
			name: "loading: shows the loading status and no editor",
			props: { state: { status: "loading" } },
			contains: ['role="status"', "読み込み中です"],
			absent: ['aria-label="1行目の開始"', ">保存<"],
		},
		{
			name: "failed: shows the error and the retry button",
			props: { state: { status: "failed", message: "読み込めません" } },
			contains: ['role="alert"', "読み込めません", "再読み込み"],
			absent: ['aria-label="1行目の開始"'],
		},
	])("$name", ({ props, contains, absent }) => {
		const markup = renderToStaticMarkup(
			<SubtitleEditorView {...baseProps} {...props} />,
		);
		for (const expected of contains) {
			expect(markup).toContain(expected);
		}
		for (const unexpected of absent) {
			expect(markup).not.toContain(unexpected);
		}
	});
	it("hides the editing actions without the permission", () => {
		const withPermission = renderToStaticMarkup(
			<SubtitleEditorView {...baseProps} />,
		);
		const withoutPermission = renderToStaticMarkup(
			<SubtitleEditorView {...baseProps} canEdit={false} />,
		);
		expect(withPermission).toContain("行を追加");
		expect(withoutPermission).not.toContain("行を追加");
	});

	it("puts start, end, text, play and delete in one row, the text in a field that grows", () => {
		const markup = renderToStaticMarkup(<SubtitleEditorView {...baseProps} />);
		const row =
			markup
				.split("<li ")
				.find((segment) => segment.includes('aria-label="1行目の開始"')) ?? "";
		expect(row).not.toBe("");
		for (const label of [
			'aria-label="1行目の開始"',
			'aria-label="1行目の終了"',
			'aria-label="1行目を再生"',
			'aria-label="1行目を削除"',
		]) {
			expect(row).toContain(label);
		}
		const text =
			row
				.split("<textarea")
				.find((segment) => segment.includes('aria-label="1行目の文字"')) ?? "";
		expect(text).not.toBe("");
		expect(text).toContain("field-sizing-content");
		expect(row).not.toContain('<input aria-label="1行目の文字"');
	});

	it("draws each row without a frame and sizes the icon buttons to 36px", () => {
		const markup = renderToStaticMarkup(<SubtitleEditorView {...baseProps} />);
		const row =
			markup
				.split("<li ")
				.find((segment) => segment.includes('aria-label="1行目の開始"')) ?? "";
		expect(row).not.toContain("rounded-lg");
		expect(row).toContain("size-9");
	});

	it("gives the video a 340px column beside the list on a wide screen", () => {
		const markup = renderToStaticMarkup(<SubtitleEditorView {...baseProps} />);
		expect(markup).toContain("md:grid-cols-[340px_");
		expect(markup).toContain("md:sticky");
		expect(markup).toContain('aria-label="字幕の元の動画"');
	});

	it("puts the text on its own second level on a phone", () => {
		const markup = renderToStaticMarkup(<SubtitleEditorView {...baseProps} />);
		const row =
			markup
				.split("<li ")
				.find((segment) => segment.includes('aria-label="1行目の開始"')) ?? "";
		const textColumn =
			row
				.split('<div class="')
				.find((segment) => segment.includes("basis-full")) ?? "";
		expect(textColumn).toContain("basis-full");
		expect(textColumn).toContain("field-sizing-content");
	});

	it("puts the text with its play and delete buttons on the second level of a phone row", () => {
		const markup = renderToStaticMarkup(<SubtitleEditorView {...baseProps} />);
		const row =
			markup
				.split("<li ")
				.find((segment) => segment.includes('aria-label="1行目の開始"')) ?? "";
		const group =
			row
				.split('<div class="')
				.find((segment) => segment.includes('aria-label="1行目の文字"')) ?? "";
		expect(group).toContain("basis-full");
		expect(group).toContain('aria-label="1行目を再生"');
		expect(group).toContain('aria-label="1行目を削除"');
	});
});
