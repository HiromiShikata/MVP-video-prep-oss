import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { ClipChecksResponse } from "../../domain/api";
import { ClipChecksView, type ClipChecksViewProps } from "./ClipChecksView";

const response: ClipChecksResponse = {
	clipCandidate: {
		id: "c1",
		sourceMediaId: "m1",
		startSeconds: 120,
		endSeconds: 170,
		title: "Example title",
		reason: "Example reason",
		status: "adopted",
	},
	styleGuide: { id: "sg1", name: "Example style guide" },
	total: 2,
	items: [
		{
			check: {
				id: "k1",
				clipCandidateId: "c1",
				styleGuideId: "g1",
				itemCode: "duration",
				verdict: "match",
			},
			rule: { itemCode: "duration", targetSeconds: 60 },
			observation: {
				durationSeconds: 50,
				subtitlePosition: null,
				maxSubtitleCharsPerLine: null,
			},
		},
		{
			check: {
				id: "k2",
				clipCandidateId: "c1",
				styleGuideId: "g1",
				itemCode: "subtitle_position",
				verdict: "fix",
			},
			rule: { itemCode: "subtitle_position", position: "bottom" },
			observation: {
				durationSeconds: 50,
				subtitlePosition: "top",
				maxSubtitleCharsPerLine: null,
			},
		},
	],
};

const baseProps: ClipChecksViewProps = {
	canCheck: true,
	state: { status: "loaded", data: response },
	filter: "all",
	notice: null,
	isBusy: false,
	breadcrumbs: [{ label: "基準との照合" }],
	sourceMediaUrl: "/api/tenants/t1/source-media/m1/content",
	playback: null,
	correctionTarget: (itemCode) =>
		itemCode === "duration"
			? {
					label: "時間の範囲を直す",
					href: "/tenants/t1/source-media/m1/clip-candidates",
				}
			: {
					label: "字幕を直す",
					href: "/tenants/t1/clip-candidates/c1/subtitles",
				},
	onRetry: () => {},
	onRunChecks: () => {},
	onFilterChange: () => {},
};

describe("ClipChecksView", () => {
	it.each<{
		name: string;
		props: Partial<ClipChecksViewProps>;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "results: shows each item with its criterion, observation and verdict",
			props: {},
			contains: [
				"照合を開始",
				"尺",
				"60 秒以下",
				"50 秒",
				"テロップの位置",
				"下",
				"合う",
				"直す",
				'href="/tenants/t1/clip-candidates/c1/subtitles"',
				"字幕を直す",
				'aria-pressed="true"',
			],
			absent: ["照合の結果はまだありません"],
		},
		{
			name: "fix filter: keeps the fix row and hides the match row",
			props: { filter: "fix" },
			contains: ["テロップの位置"],
			absent: ["60 秒以下"],
		},
		{
			name: "no results: shows the empty title",
			props: {
				state: { status: "loaded", data: { ...response, items: [], total: 0 } },
			},
			contains: ["照合の結果はまだありません"],
			absent: ["<table"],
		},
		{
			name: "loading: shows the loading status",
			props: { state: { status: "loading" } },
			contains: ['role="status"', "読み込み中です"],
			absent: ["<table", "照合を開始"],
		},
		{
			name: "failed: shows the error and the retry button",
			props: { state: { status: "failed", message: "読み込めません" } },
			contains: ['role="alert"', "読み込めません", "再読み込み"],
			absent: ["<table"],
		},
	])("$name", ({ props, contains, absent }) => {
		const markup = renderToStaticMarkup(
			<ClipChecksView {...baseProps} {...props} />,
		);
		for (const expected of contains) {
			expect(markup).toContain(expected);
		}
		for (const unexpected of absent) {
			expect(markup).not.toContain(unexpected);
		}
	});

	it("shows the empty state with a link to the style guides when no style guide exists", () => {
		const markup = renderToStaticMarkup(
			<ClipChecksView
				{...baseProps}
				styleGuideMissing
				styleGuidesHref="/tenants/t1/style-guides"
			/>,
		);
		expect(markup).toContain("制作基準の一覧へ");
		expect(markup).toContain('href="/tenants/t1/style-guides"');
	});

	it("shows the style guide name in the header", () => {
		const markup = renderToStaticMarkup(
			<ClipChecksView {...baseProps} styleGuideName="Example style guide" />,
		);
		expect(markup).toContain("Example style guide");
	});
	it('hides "照合を開始" without its permission and shows it with it', () => {
		const withPermission = renderToStaticMarkup(
			<ClipChecksView {...baseProps} />,
		);
		const withoutPermission = renderToStaticMarkup(
			<ClipChecksView {...baseProps} canCheck={false} />,
		);
		expect(withPermission).toContain("照合を開始");
		expect(withoutPermission).not.toContain("照合を開始");
	});

	it("keeps the count cards at their natural height beside the video", () => {
		const markup = renderToStaticMarkup(<ClipChecksView {...baseProps} />);
		expect(markup).toContain("md:items-start");
	});
});
