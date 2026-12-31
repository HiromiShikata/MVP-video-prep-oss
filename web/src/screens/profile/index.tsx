import { useState } from "react";
import { ApiError } from "../../api/apiClient";
import type { SessionState } from "../../session/session";
import {
	hasPasswordChangeErrors,
	validatePasswordChange,
	validateProfileName,
	type PasswordChangeErrors,
	type PasswordChangeInput,
} from "./domain/profileInput";
import {
	ProfileView,
	type ProfileFormValues,
} from "./adapter/presentation/ProfileView";
import { useProfile } from "./adapter/repository/useProfile";

export type ProfileScreenProps = {
	session: SessionState;
	onSaved: () => void;
};

const NO_PASSWORD: PasswordChangeInput = {
	currentPassword: "",
	newPassword: "",
	newPasswordConfirmation: "",
};
const NO_PASSWORD_ERRORS: PasswordChangeErrors = {
	currentPassword: null,
	newPassword: null,
	newPasswordConfirmation: null,
};

const saveFailureMessage = (error: unknown): string =>
	error instanceof ApiError && error.status === 0
		? "通信できませんでした。時間をおいて再度お試しください。"
		: "保存できませんでした。時間をおいて再度お試しください。";

const passwordFailureMessage = (error: unknown): string => {
	if (
		error instanceof ApiError &&
		error.code === "current_password_incorrect"
	) {
		return "現在のパスワードが正しくありません。";
	}
	return saveFailureMessage(error);
};

export function ProfileScreen({ session, onSaved }: ProfileScreenProps) {
	const { updateProfile, changePassword } = useProfile();
	const [values, setValues] = useState<ProfileFormValues>({
		name: session.user.name,
		displayLanguage: session.user.displayLanguage,
	});
	const [nameError, setNameError] = useState<string | null>(null);
	const [isSavingProfile, setIsSavingProfile] = useState(false);
	const [profileMessage, setProfileMessage] = useState<string | null>(null);
	const [passwordInput, setPasswordInput] =
		useState<PasswordChangeInput>(NO_PASSWORD);
	const [passwordErrors, setPasswordErrors] =
		useState<PasswordChangeErrors>(NO_PASSWORD_ERRORS);
	const [isChangingPassword, setIsChangingPassword] = useState(false);
	const [passwordMessage, setPasswordMessage] = useState<string | null>(null);

	const saveProfile = () => {
		const error = validateProfileName(values.name);
		setNameError(error);
		if (error !== null) {
			return;
		}
		setIsSavingProfile(true);
		setProfileMessage(null);
		updateProfile({
			name: values.name,
			displayLanguage: values.displayLanguage,
		}).then(
			() => {
				setIsSavingProfile(false);
				setProfileMessage("保存しました。");
				onSaved();
			},
			(error: unknown) => {
				setIsSavingProfile(false);
				setProfileMessage(saveFailureMessage(error));
			},
		);
	};

	const changePasswordSubmit = () => {
		const errors = validatePasswordChange(passwordInput);
		setPasswordErrors(errors);
		if (hasPasswordChangeErrors(errors)) {
			return;
		}
		setIsChangingPassword(true);
		setPasswordMessage(null);
		changePassword(
			passwordInput.currentPassword,
			passwordInput.newPassword,
		).then(
			() => {
				setIsChangingPassword(false);
				setPasswordInput(NO_PASSWORD);
				setPasswordMessage("パスワードを変更しました。");
			},
			(error: unknown) => {
				setIsChangingPassword(false);
				setPasswordMessage(passwordFailureMessage(error));
			},
		);
	};

	return (
		<ProfileView
			values={values}
			nameError={nameError}
			onChangeName={(name) => {
				setValues((current) => ({ ...current, name }));
				setNameError(null);
			}}
			onChangeDisplayLanguage={(displayLanguage) =>
				setValues((current) => ({ ...current, displayLanguage }))
			}
			onSaveProfile={saveProfile}
			isSavingProfile={isSavingProfile}
			profileMessage={profileMessage}
			passwordInput={passwordInput}
			passwordErrors={passwordErrors}
			onChangePassword={(field, value) =>
				setPasswordInput((current) => ({ ...current, [field]: value }))
			}
			onChangePasswordSubmit={changePasswordSubmit}
			isChangingPassword={isChangingPassword}
			passwordMessage={passwordMessage}
		/>
	);
}
