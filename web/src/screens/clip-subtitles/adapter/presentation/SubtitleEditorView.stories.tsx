import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ClipSubtitlesResponse } from "../../domain/api";
import { toEditableSubtitleLines } from "../../domain/subtitleLineEdit";
import { SubtitleEditorView } from "./SubtitleEditorView";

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
			startMs: 0,
			endMs: 2500,
			text: "Example line one",
		},
		{
			id: "l2",
			subtitleDraftId: "d1",
			startMs: 2500,
			endMs: 5000,
			text: "Example line two",
		},
	],
};

const noDraft: ClipSubtitlesResponse = {
	clipCandidate,
	draft: null,
	lines: [],
};

const breadcrumbs = [
	{ label: "素材", href: "/tenants/t1/source-media" },
	{
		label: "切り抜き候補",
		href: "/tenants/t1/source-media/m1/clip-candidates",
	},
	{ label: "字幕の編集" },
];

const meta = {
	title: "Screens/ClipSubtitles/SubtitleEditorView",
	component: SubtitleEditorView,
	args: {
		canEdit: true,
		state: { status: "loaded", data: withDraft },
		lines: toEditableSubtitleLines(withDraft.lines),
		lineErrors: {},
		notice: null,
		isBusy: false,
		breadcrumbs,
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
	},
} satisfies Meta<typeof SubtitleEditorView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Editing: Story = {};
export const NoDraft: Story = {
	args: {
		state: { status: "loaded", data: noDraft },
		lines: [],
	},
};
export const LineErrors: Story = {
	args: {
		lineErrors: { 1: "終了は開始より後にします。" },
		notice: "保存できない行があります。",
	},
};
export const Loading: Story = { args: { state: { status: "loading" } } };
export const Failed: Story = {
	args: {
		state: { status: "failed", message: "字幕を読み込めませんでした。" },
	},
};
