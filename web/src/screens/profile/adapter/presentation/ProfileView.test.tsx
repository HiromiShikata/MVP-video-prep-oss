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
				'for="profile-current-password"',
				'for="profile-new-password"',
				'for="profile-new-password-confirmation"',
				'autoComplete="new-password"',
				">保存<",
				">変更<",
			],
			absent: ['role="status"', 'role="alert"', "表示言語"],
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

	it("uses the complete password labels", () => {
		const markup = renderToStaticMarkup(<ProfileView {...baseProps} />);
		expect(markup).toContain(">現在のパスワード<");
		expect(markup).toContain(">新しいパスワード<");
		expect(markup).toContain(">新しいパスワード（確認）<");
	});

	it("has one primary action across the profile screen", () => {
		const markup = renderToStaticMarkup(<ProfileView {...baseProps} />);
		expect(markup.match(/bg-primary/g) ?? []).toHaveLength(1);
	});
});
