import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
	StyleGuideDetailView,
	type StyleGuideDetailViewProps,
} from "./StyleGuideDetailView";
import type { StyleGuideReferenceVideo } from "../../../../../../src/domain/entity/styleGuideReferenceVideo";

const guide = {
	id: "g1",
	tenantId: "t1",
	name: "Example style guide",
	updatedAt: "2026-12-31T01:15:00Z",
};

const baseProps: StyleGuideDetailViewProps = {
	canEdit: true,
	guide: { status: "loaded", data: guide },
	rules: {
		status: "loaded",
		data: [
			{
				id: "r1",
				styleGuideId: "g1",
				status: "confirmed",
				value: { itemCode: "duration", targetSeconds: 75 },
			},
		],
	},
	referenceVideos: { status: "loaded", data: [] },
	tab: "rules",
	breadcrumbs: [{ label: "制作基準" }],
	onSelectTab: () => {},
	onRetry: () => {},
	onEdit: () => {},
	onRegisterReferenceVideo: () => {},
};

const render = (props: Partial<StyleGuideDetailViewProps>) =>
	renderToStaticMarkup(<StyleGuideDetailView {...baseProps} {...props} />);

describe("StyleGuideDetailView", () => {
	it("shows the guide name as the title and both tabs", () => {
		const markup = render({});
		expect(markup).toContain("Example style guide");
		expect(markup).toContain("項目");
		expect(markup).toContain("参考動画");
	});

	it("lists the three items, marking the duration as an upper limit", () => {
		const markup = render({});
		expect(markup).toContain("テロップの位置");
		expect(markup).toContain("字幕の文字数");
		expect(markup).toContain("上限 00:01:15");
		expect(markup).toContain("確定");
		expect(markup).toContain("項目を編集");
	});

	it("shows the reference videos tab with its empty state and a register action", () => {
		const markup = render({ tab: "reference-videos" });
		expect(markup).toContain("参考動画がありません");
		expect(markup).toContain("参考動画を登録");
	});

	it("shows an empty state with the next steps instead of blank rows when the guide has no rules", () => {
		const markup = render({ rules: { status: "loaded", data: [] } });
		expect(markup).not.toContain("—");
		expect(markup).toContain("項目がありません");
		expect(markup).toContain("参考動画を登録");
		expect(markup).toContain("項目を入力");
	});

	it("lists a registered reference video with its length", () => {
		const markup = render({
			tab: "reference-videos",
			referenceVideos: {
				status: "loaded",
				data: [
					{
						id: "v1",
						styleGuideId: "g1",
						fileKey: "reference/v1",
						durationSeconds: 540,
						kind: "finished",
					},
				],
			},
		});
		expect(markup).toContain("完成版");
		expect(markup).toContain("00:09:00");
	});

	it.each([
		{
			name: "a known file name",
			fileName: "reference-example.mp4",
			expected: "reference-example.mp4",
		},
		{ name: "an unknown legacy file name", fileName: null, expected: "—" },
	])("shows $name in the reference video list", ({ fileName, expected }) => {
		const video = {
			id: "v1",
			styleGuideId: "g1",
			fileKey: "reference/v1",
			durationSeconds: 540,
			kind: "finished" as const,
			fileName,
		} as StyleGuideReferenceVideo;
		const markup = render({
			tab: "reference-videos",
			referenceVideos: { status: "loaded", data: [video] },
		});
		expect(markup).toContain(expected);
	});

	it("shows a loading state and a failure with retry for an unread resource", () => {
		expect(render({ rules: { status: "loading" } })).toContain(
			"読み込み中です",
		);
		const failed = render({
			rules: { status: "failed", message: "項目を読み込めませんでした。" },
		});
		expect(failed).toContain("項目を読み込めませんでした。");
		expect(failed).toContain("再読み込み");
	});
	it("marks a rule the draft made as 案 until a person confirms it", () => {
		const markup = render({
			rules: {
				status: "loaded",
				data: [
					{
						id: "r1",
						styleGuideId: "g1",
						status: "draft",
						value: { itemCode: "duration", targetSeconds: 75 },
					},
				],
			},
		});
		expect(markup).toContain("案");
		expect(markup).not.toContain("未確定");
	});
	it('hides "項目を編集" without its permission and shows it with it', () => {
		const withPermission = renderToStaticMarkup(
			<StyleGuideDetailView {...baseProps} />,
		);
		const withoutPermission = renderToStaticMarkup(
			<StyleGuideDetailView {...baseProps} canEdit={false} />,
		);
		expect(withPermission).toContain("項目を編集");
		expect(withoutPermission).not.toContain("項目を編集");
	});
});
