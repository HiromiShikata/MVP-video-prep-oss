import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
	SourceMediaListView,
	type SourceMediaListViewProps,
} from "./SourceMediaListView";
import type { SourceMediaListItem } from "../../domain/sourceMediaListRow";

const sourceMedia: SourceMediaListItem = {
	id: "m1",
	tenantId: "t1",
	name: "Example recording",
	fileKey: "source/m1",
	durationSeconds: 3725,
	processingState: { kind: "processing" },
	rightsConfirmedAt: "2026-12-30T09:00:00Z",
	registeredByTenantUserId: "u1",
	registeredAt: "2026-12-30T09:00:00Z",
	retentionExpiresAt: "2027-01-29T09:00:00Z",
	proposedClipCandidateCount: 2,
	fixCheckCount: 1,
};

const baseProps: SourceMediaListViewProps = {
	canRegister: true,
	state: {
		status: "loaded",
		data: [sourceMedia],
	},
	onRetry: () => {},
	onRegister: () => {},
	onOpen: () => {},
};

const render = (props: Partial<SourceMediaListViewProps>) =>
	renderToStaticMarkup(<SourceMediaListView {...baseProps} {...props} />);

describe("SourceMediaListView", () => {
	it("lists the name, length, state and registration day of each source", () => {
		const markup = render({});
		expect(markup).toContain("Example recording");
		expect(markup).toContain("01:02:05");
		expect(markup).toContain("処理中");
		expect(markup).toContain("2026-12-30");
	});

	it("shows the clip candidates waiting for a check and the fixes as columns", () => {
		const markup = render({});
		expect(markup).toContain("確認待ち");
		expect(markup).toContain("直す");
		expect(markup).toContain(">2<");
		expect(markup).toContain(">1<");
	});

	it("shows the empty state with a register action", () => {
		const markup = render({ state: { status: "loaded", data: [] } });
		expect(markup).toContain("素材はまだありません");
		expect(markup).toContain("素材を登録");
	});

	it("shows loading and failure states", () => {
		expect(render({ state: { status: "loading" } })).toContain(
			"読み込み中です",
		);
		const failed = render({
			state: { status: "failed", message: "素材を読み込めませんでした。" },
		});
		expect(failed).toContain("素材を読み込めませんでした。");
		expect(failed).toContain("再読み込み");
	});

	it("shows a Japanese failure reason and rerun for an operable failed item", () => {
		const markup = render({
			canRerun: true,
			state: {
				status: "loaded",
				data: [
					{
						...sourceMedia,
						processingState: {
							kind: "failed",
							reason: "AI service failed. Run it again.",
							reasonCode: "service_failed",
						},
					},
				],
			},
		});
		expect(markup).toContain(
			"AI サービスで処理に失敗しました。再実行できます。",
		);
		expect(markup).toContain(">再実行<");
	});

	it("does not show rerun to a user without media register permission", () => {
		const markup = render({
			state: {
				status: "loaded",
				data: [
					{
						...sourceMedia,
						processingState: {
							kind: "failed",
							reason: "AI service failed. Run it again.",
							reasonCode: "service_failed",
						},
					},
				],
			},
		});
		expect(markup).not.toContain(">再実行<");
	});

	it('hides "素材を登録" without its permission and shows it with it', () => {
		const withPermission = renderToStaticMarkup(
			<SourceMediaListView {...baseProps} />,
		);
		const withoutPermission = renderToStaticMarkup(
			<SourceMediaListView {...baseProps} canRegister={false} />,
		);
		expect(withPermission).toContain("素材を登録");
		expect(withoutPermission).not.toContain("素材を登録");
	});

	it("keeps the status badge as wide as its text, not the cell", () => {
		expect(render({})).toContain("flex flex-col items-start gap-1");
	});
	it("puts the open action at the right edge of its cell", () => {
		const cell =
			render({})
				.split("<td")
				.find((segment) => segment.includes(">開く<")) ?? "";
		expect(cell).toContain("justify-end");
	});
});
