import type { Meta, StoryObj } from "@storybook/react-vite";
import { InvitationAcceptView } from "./InvitationAcceptView";

const noErrors = { name: null, password: null, passwordConfirmation: null };
const emptyInput = { name: "", password: "", passwordConfirmation: "" };

const meta = {
	title: "Screens/InvitationAccept/InvitationAcceptView",
	component: InvitationAcceptView,
	args: {
		productName: "StyleCut",
		lookup: {
			status: "loaded",
			data: { tenant: { name: "Example Tenant" }, email: "member@example.com" },
		},
		onRetry: () => {},
		input: emptyInput,
		errors: noErrors,
		onChangeName: () => {},
		onChangePassword: () => {},
		onChangePasswordConfirmation: () => {},
		onSubmit: () => {},
		isSubmitting: false,
		submitErrorMessage: null,
	},
} satisfies Meta<typeof InvitationAcceptView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Form: Story = {};
export const WithErrors: Story = {
	args: {
		input: { name: "", password: "short", passwordConfirmation: "other" },
		errors: {
			name: "名前を入力してください。",
			password: "パスワードは 8 文字以上にしてください。",
			passwordConfirmation: "パスワードが一致しません。",
		},
	},
};
export const Loading: Story = { args: { lookup: { status: "loading" } } };
export const Expired: Story = {
	args: {
		lookup: {
			status: "failed",
			message:
				"この招待リンクは期限が切れています。Owner に新しい招待リンクを依頼してください。",
		},
	},
};
