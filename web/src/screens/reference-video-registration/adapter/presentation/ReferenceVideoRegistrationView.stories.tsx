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
		form: { file: null, durationText: "", kind: "finished" },
		errors: noErrors,
		isSaving: false,
		failureMessage: null,
		onSelectFile: () => {},
		onChangeDuration: () => {},
		onSubmit: () => {},
		onCancel: () => {},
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
			durationText: "00:09:00",
			kind: "finished",
		},
	},
};
export const ValidationErrors: Story = {
	args: {
		errors: {
			file: "動画のファイルを選んでください。",
			duration: "00:00:00 の形で、1 秒以上を入力してください。",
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
