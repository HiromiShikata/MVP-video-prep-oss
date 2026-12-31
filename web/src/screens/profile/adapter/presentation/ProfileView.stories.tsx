import type { Meta, StoryObj } from "@storybook/react-vite";
import { ProfileView } from "./ProfileView";

const noErrors = {
	currentPassword: null,
	newPassword: null,
	newPasswordConfirmation: null,
};
const emptyPassword = {
	currentPassword: "",
	newPassword: "",
	newPasswordConfirmation: "",
};

const meta = {
	title: "Screens/Profile/ProfileView",
	component: ProfileView,
	args: {
		values: { name: "Example Member", displayLanguage: "ja" },
		nameError: null,
		onChangeName: () => {},
		onChangeDisplayLanguage: () => {},
		onSaveProfile: () => {},
		isSavingProfile: false,
		profileMessage: null,
		passwordInput: emptyPassword,
		passwordErrors: noErrors,
		onChangePassword: () => {},
		onChangePasswordSubmit: () => {},
		isChangingPassword: false,
		passwordMessage: null,
	},
} satisfies Meta<typeof ProfileView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Saved: Story = { args: { profileMessage: "保存しました。" } };
export const WithErrors: Story = {
	args: {
		values: { name: "", displayLanguage: "en" },
		nameError: "名前を入力してください。",
		passwordInput: {
			currentPassword: "",
			newPassword: "short",
			newPasswordConfirmation: "other",
		},
		passwordErrors: {
			currentPassword: "現在のパスワードを入力してください。",
			newPassword: "新しいパスワードは 8 文字以上にしてください。",
			newPasswordConfirmation: "新しいパスワードが一致しません。",
		},
	},
};
