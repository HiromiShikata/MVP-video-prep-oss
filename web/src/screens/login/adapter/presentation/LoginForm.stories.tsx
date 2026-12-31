import type { Meta, StoryObj } from "@storybook/react-vite";
import { LoginForm } from "./LoginForm";

const meta = {
	title: "Screens/Login/LoginForm",
	component: LoginForm,
	args: {
		email: "",
		password: "",
		onEmailChange: () => {},
		onPasswordChange: () => {},
		onSubmit: () => {},
		isSubmitting: false,
		errorMessage: null,
	},
} satisfies Meta<typeof LoginForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Empty: Story = {};
export const Filled: Story = {
	args: { email: "user@example.com", password: "password-value" },
};
export const Submitting: Story = {
	args: {
		email: "user@example.com",
		password: "password-value",
		isSubmitting: true,
	},
};
export const WithError: Story = {
	args: {
		email: "user@example.com",
		password: "wrong",
		errorMessage: "メールアドレスかパスワードが正しくありません。",
	},
};
