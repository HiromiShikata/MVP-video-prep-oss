import type { Meta, StoryObj } from "@storybook/react-vite";
import { ReferenceVideoRegistrationView } from "./ReferenceVideoRegistrationView";

const noErrors = { file: null, duration: null };

const meta = {
	title: "Screens/ReferenceVideoRegistration/ReferenceVideoRegistrationView",
	component: ReferenceVideoRegistrationView,
	args: {
		breadcrumbs: [
			{ label: "制作基準", href: "/tenants/t1/style-guides" },
			{ label: "制作基準の詳細", href: "/tenants/t1/style-guides/g1" },
			{ label: "参考動画の登録" },
		],
		form: { file: null, durationSeconds: null, kind: "finished" },
		errors: noErrors,
		isSaving: false,
		failureMessage: null,
		draft: { status: "idle" },
		onSelectFile: () => {},
		onSubmit: () => {},
		onCancel: () => {},
		onRetryDraft: () => {},
		onOpenStyleGuide: () => {},
	},
} satisfies Meta<typeof ReferenceVideoRegistrationView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const Filled: Story = {
	args: {
		form: {
			file: new File(["example"], "reference-example.mp4", {
				type: "video/mp4",
			}),
			durationSeconds: 540,
			kind: "finished",
		},
	},
};
export const ValidationErrors: Story = {
	args: {
		errors: {
			file: "動画のファイルを選んでください。",
			duration:
				"動画の尺を読み取れませんでした。1 秒以上の動画を選び直してください。",
		},
	},
};
export const Uploading: Story = {
	args: { isSaving: true },
};
export const Failed: Story = {
	args: {
		failureMessage:
			"参考動画を登録できませんでした。ファイルと尺を確認して再度お試しください。",
	},
};
export const FailedWithPermission: Story = {
	args: {
		failureMessage: "AI サービスで処理に失敗しました。再実行できます。",
		failureReasonCode: "service_failed",
		canRerun: true,
		onRerun: () => {},
	},
};
export const FailedWithoutPermission: Story = {
	args: {
		failureMessage: "AI サービスで処理に失敗しました。再実行できます。",
		failureReasonCode: "service_failed",
		canRerun: false,
	},
};

export const DraftFailed: Story = {
	args: {
		draft: {
			status: "failed",
			message: "案を作成できませんでした。作り直してください。",
		},
	},
};
