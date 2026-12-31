import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProfileView, type ProfileViewProps } from "./ProfileView";

const baseProps: ProfileViewProps = {
	values: { name: "Example Member", displayLanguage: "ja" },
	nameError: null,
	onChangeName: () => {},
	onChangeDisplayLanguage: () => {},
	onSaveProfile: () => {},
	isSavingProfile: false,
	profileMessage: null,
	passwordInput: {
		currentPassword: "",
		newPassword: "",
		newPasswordConfirmation: "",
	},
	passwordErrors: {
		currentPassword: null,
		newPassword: null,
		newPasswordConfirmation: null,
	},
	onChangePassword: () => {},
	onChangePasswordSubmit: () => {},
	isChangingPassword: false,
	passwordMessage: null,
};

describe("ProfileView", () => {
	it.each<{
		name: string;
		props: Partial<ProfileViewProps>;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "shows the basic and password sections with labelled fields",
			props: {},
			contains: [
				">基本<",
				">パスワード<",
				'for="profile-name"',
				'for="profile-display-language"',
				'for="profile-current-password"',
				'autoComplete="new-password"',
				">保存<",
				">変更<",
			],
			absent: ['role="status"', 'role="alert"'],
		},
		{
			name: "a saved message is announced as a status",
			props: { profileMessage: "保存しました。" },
			contains: ['role="status"', "保存しました。"],
			absent: [],
		},
		{
			name: "a name error is linked to the name input",
			props: { nameError: "名前を入力してください。" },
			contains: [
				'aria-describedby="profile-name-error"',
				"名前を入力してください。",
			],
			absent: [],
		},
		{
			name: "saving disables the save button",
			props: { isSavingProfile: true },
			contains: ["保存中", "disabled"],
			absent: [],
		},
		{
			name: "the display language offers Japanese and English",
			props: {},
			contains: [
				'<option value="ja" selected="">日本語</option>',
				'<option value="en">English</option>',
			],
			absent: [],
		},
	])("$name", ({ props, contains, absent }) => {
		const markup = renderToStaticMarkup(
			<ProfileView {...baseProps} {...props} />,
		);
		for (const expected of contains) {
			expect(markup).toContain(expected);
		}
		for (const unexpected of absent) {
			expect(markup).not.toContain(unexpected);
		}
	});
});
