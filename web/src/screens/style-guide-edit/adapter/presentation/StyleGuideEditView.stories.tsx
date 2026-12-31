import type { Meta, StoryObj } from "@storybook/react-vite";
import { StyleGuideEditView } from "./StyleGuideEditView";

const noErrors = { duration: null, subtitlePosition: null, charsPerLine: null };

const breadcrumbs = [
	{ label: "制作基準", href: "/tenants/t1/style-guides" },
	{ label: "制作基準の詳細", href: "/tenants/t1/style-guides/g1" },
	{ label: "制作基準の編集" },
];

const meta = {
	title: "Screens/StyleGuides/StyleGuideEditView",
	component: StyleGuideEditView,
	args: {
		title: "Example style guide",
		breadcrumbs,
		form: {
			duration: "",
			subtitlePosition: "",
			charsPerLine: "",
			status: "draft",
		},
		loadState: { status: "loaded", data: [] },
		errors: noErrors,
		isSaving: false,
		saveFailureMessage: null,
		onRetry: () => {},
		onChange: () => {},
		onSave: () => {},
	},
} satisfies Meta<typeof StyleGuideEditView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithoutItems: Story = {};
export const WithItems: Story = {
	args: {
		form: {
			duration: "00:01:15",
			subtitlePosition: "bottom",
			charsPerLine: "16",
			status: "confirmed",
		},
	},
};
export const ValidationErrors: Story = {
	args: {
		errors: {
			duration: "尺を入力してください。",
			subtitlePosition: "テロップの位置を選んでください。",
			charsPerLine: "字幕の文字数を入力してください。",
		},
	},
};
export const Saving: Story = {
	args: {
		isSaving: true,
		form: {
			duration: "00:01:15",
			subtitlePosition: "bottom",
			charsPerLine: "16",
			status: "draft",
		},
	},
};
export const SaveFailed: Story = {
	args: {
		saveFailureMessage:
			"制作基準を保存できませんでした。入力内容を確認して再度お試しください。",
		form: {
			duration: "00:01:15",
			subtitlePosition: "bottom",
			charsPerLine: "16",
			status: "draft",
		},
	},
};
export const Loading: Story = {
	args: { form: null, loadState: { status: "loading" } },
};
export const LoadFailed: Story = {
	args: {
		form: null,
		loadState: { status: "failed", message: "項目を読み込めませんでした。" },
	},
};
