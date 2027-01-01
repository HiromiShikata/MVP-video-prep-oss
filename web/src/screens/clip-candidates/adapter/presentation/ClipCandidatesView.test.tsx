import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ClipCandidate } from "../../../../../../src/domain/entity/clipCandidate";
import {
	ClipCandidatesView,
	type ClipCandidatesViewProps,
} from "./ClipCandidatesView";

const candidate = (
	id: string,
	status: ClipCandidate["status"],
): ClipCandidate => ({
	id,
	sourceMediaId: "m1",
	startSeconds: 120,
	endSeconds: 180,
	title: `Title ${id}`,
	reason: `Reason ${id}`,
	status,
});

const baseProps: ClipCandidatesViewProps = {
	canCreateCandidates: true,
	canEditCandidates: true,
	state: {
		status: "loaded",
		data: {
			sourceMedia: { id: "m1", name: "Example", durationSeconds: 3600 },
			items: [candidate("c1", "proposed"), candidate("c2", "adopted")],
		},
	},
	transcript: { status: "loaded", data: [] },
	tab: "proposed",
	notice: null,
	rangeError: null,
	isBusy: false,
	sourceMediaListPath: "/tenants/t1/source-media",
	onRetry: () => {},
	onTabChange: () => {},
	onCreateCandidates: () => {},
	onDecide: () => {},
	onReviseRange: () => {},
	sourceMediaUrl: "/api/tenants/t1/source-media/m1/content",
	playback: null,
	onPlayCandidate: () => {},
	onOpenSubtitles: () => {},
	onOpenChecks: () => {},
};

describe("ClipCandidatesView", () => {
	it("shows the failed processing reason and an operable rerun notice", () => {
		const markup = renderToStaticMarkup(
			<ClipCandidatesView
				{...baseProps}
				{...({
					processingState: {
						kind: "failed",
						reason: "AI service failed. Run it again.",
						reasonCode: "service_failed",
					},
					onRerun: () => {},
				} as unknown as ClipCandidatesViewProps)}
			/>,
		);
		expect(markup).toContain(
			"AI サービスで処理に失敗しました。再実行できます。",
		);
		expect(markup).toContain(">再実行<");
	});
	it.each<{
		name: string;
		props: Partial<ClipCandidatesViewProps>;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "proposed tab: lists only the proposed candidate with adopt and exclude",
			props: {},
			contains: [
				"Title c1",
				"Reason c1",
				"候補を作成",
				"確認待ち",
				"00:02:00",
				"00:03:00",
				'aria-label="開始"',
				'aria-label="終了"',
				">採用<",
				">除外<",
			],
			absent: ["Title c2", 'role="alert"'],
		},
		{
			name: "adopted tab: lists only the adopted candidate, offering exclude alone",
			props: { tab: "adopted" },
			contains: ["Title c2", ">除外<"],
			absent: ["Title c1"],
		},
		{
			name: "empty: shows the empty title of the tab and no table",
			props: {
				state: {
					status: "loaded",
					data: {
						sourceMedia: { id: "m1", name: "Example", durationSeconds: 3600 },
						items: [],
					},
				},
			},
			contains: ["確認待ちの候補はありません", "文字起こしはまだありません"],
			absent: ["<table"],
		},
		{
			name: "transcript with segments: shows the start time and text",
			props: {
				transcript: {
					status: "loaded",
					data: [{ startMs: 65000, endMs: 70000, text: "Example line" }],
				},
			},
			contains: ["00:01:05", "Example line"],
			absent: ["文字起こしはまだありません"],
		},
		{
			name: "loading: shows the loading status and no list",
			props: { state: { status: "loading" } },
			contains: ['role="status"', "読み込み中です"],
			absent: ["<table", "候補を作成"],
		},
		{
			name: "failed: shows the error and the retry button",
			props: {
				state: { status: "failed", message: "読み込めません" },
			},
			contains: ['role="alert"', "読み込めません", "再読み込み"],
			absent: ["<table"],
		},
		{
			name: "a notice is shown as an alert",
			props: { notice: "終了は開始より後にします。" },
			contains: ['role="alert"', "終了は開始より後にします。"],
			absent: [],
		},
	])("$name", ({ props, contains, absent }) => {
		const markup = renderToStaticMarkup(
			<ClipCandidatesView {...baseProps} {...props} />,
		);
		for (const expected of contains) {
			expect(markup).toContain(expected);
		}
		for (const unexpected of absent) {
			expect(markup).not.toContain(unexpected);
		}
	});
	it("shows a refused time as a message at the time field of its candidate", () => {
		const markup = renderToStaticMarkup(
			<ClipCandidatesView
				{...baseProps}
				rangeError={{
					candidateId: "c1",
					message: "終了は素材の長さ以内にします。",
				}}
			/>,
		);
		expect(markup).toContain("終了は素材の長さ以内にします。");
		expect(markup).toContain('data-candidate-id="c1"');
		expect(markup.indexOf("終了は素材の長さ以内にします。")).toBeGreaterThan(
			markup.indexOf('data-candidate-id="c1"'),
		);
	});
	it('hides "候補を作成" without its permission and shows it with it', () => {
		const withPermission = renderToStaticMarkup(
			<ClipCandidatesView {...baseProps} />,
		);
		const withoutPermission = renderToStaticMarkup(
			<ClipCandidatesView {...baseProps} canCreateCandidates={false} />,
		);
		expect(withPermission).toContain("候補を作成");
		expect(withoutPermission).not.toContain("候補を作成");
	});

	it("hides the 採用 button without its permission and shows it with it", () => {
		const countOf = (markup: string) => markup.split("採用").length - 1;
		const withPermission = renderToStaticMarkup(
			<ClipCandidatesView {...baseProps} />,
		);
		const withoutPermission = renderToStaticMarkup(
			<ClipCandidatesView {...baseProps} canEditCandidates={false} />,
		);
		expect(countOf(withPermission)).toBeGreaterThan(countOf(withoutPermission));
	});

	it("gives the title at least 12 characters and the time fields the width of 00:00:00", () => {
		const markup = renderToStaticMarkup(<ClipCandidatesView {...baseProps} />);
		expect(markup).toContain("min-w-[12rem]");
		expect(markup).toContain("w-24");
		expect(markup).not.toContain("w-28");
	});

	it("shows the reason under the title in the same cell and no 状態 column or line", () => {
		const markup = renderToStaticMarkup(<ClipCandidatesView {...baseProps} />);
		const titleCell =
			markup.split("<td").find((segment) => segment.includes("Title c1")) ?? "";
		expect(titleCell).toContain("Reason c1");
		expect(markup).not.toContain(">状態<");
	});
	it("keeps the reason regular weight where the title is bold, on a phone too", () => {
		const markup = renderToStaticMarkup(<ClipCandidatesView {...baseProps} />);
		expect(markup).toMatch(/class="[^"]*font-normal[^"]*">Reason c1</);
	});
});
