import type { Meta, StoryObj } from "@storybook/react-vite";
import { SourceMediaRegistrationView } from "./SourceMediaRegistrationView";

const noErrors = { name: null, file: null, rightsConfirmed: null };

const breadcrumbs = [
	{ label: "素材", href: "/tenants/t1/source-media" },
	{ label: "素材の登録" },
];

const meta = {
	title: "Screens/SourceMedia/SourceMediaRegistrationView",
	component: SourceMediaRegistrationView,
	args: {
		breadcrumbs,
		form: { name: "", file: null, rightsConfirmed: false },
		errors: noErrors,
		durationSeconds: null,
		isSending: false,
		progress: null,
		failureMessage: null,
		onChangeName: () => {},
		onSelectFile: () => {},
		onChangeRightsConfirmed: () => {},
		onSubmit: () => {},
		onCancel: () => {},
	},
} satisfies Meta<typeof SourceMediaRegistrationView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const ReadyToSubmit: Story = {
	args: {
		form: {
			name: "Example recording",
			file: new File(["x"], "example-recording.mov", {
				type: "video/quicktime",
			}),
			rightsConfirmed: true,
		},
		durationSeconds: 3725,
	},
};
export const WithoutRightsConsent: Story = {
	args: {
		form: {
			name: "Example recording",
			file: new File(["x"], "example-recording.mov", {
				type: "video/quicktime",
			}),
			rightsConfirmed: false,
		},
		durationSeconds: 3725,
		errors: {
			name: null,
			file: null,
			rightsConfirmed: "素材の利用の許諾（出演者と権利者）を確認してください。",
		},
	},
};
export const Uploading: Story = {
	args: {
		form: {
			name: "Example recording",
			file: new File(["x"], "example-recording.mov", {
				type: "video/quicktime",
			}),
			rightsConfirmed: true,
		},
		durationSeconds: 3725,
		isSending: true,
		progress: { completedParts: 3, totalParts: 8 },
	},
};
export const PartFailed: Story = {
	args: {
		form: {
			name: "Example recording",
			file: new File(["x"], "example-recording.mov", {
				type: "video/quicktime",
			}),
			rightsConfirmed: true,
		},
		durationSeconds: 3725,
		failureMessage:
			"2 番目のパートの送信に失敗しました。送信は取り消されました。もう一度登録してください。",
	},
};
