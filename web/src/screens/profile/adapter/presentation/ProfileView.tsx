import { Button } from "../../../../components/ui/Button";
import { Card } from "../../../../components/ui/Card";
import { PageHeader } from "../../../../components/ui/PageHeader";
import { SelectField } from "../../../../components/ui/SelectField";
import { TextField } from "../../../../components/ui/TextField";
import type {
	PasswordChangeErrors,
	PasswordChangeInput,
} from "../../domain/profileInput";

export type ProfileFormValues = {
	name: string;
	displayLanguage: "ja" | "en";
};

export type ProfileViewProps = {
	values: ProfileFormValues;
	nameError: string | null;
	onChangeName: (value: string) => void;
	onChangeDisplayLanguage: (value: "ja" | "en") => void;
	onSaveProfile: () => void;
	isSavingProfile: boolean;
	profileMessage: string | null;
	passwordInput: PasswordChangeInput;
	passwordErrors: PasswordChangeErrors;
	onChangePassword: (field: keyof PasswordChangeInput, value: string) => void;
	onChangePasswordSubmit: () => void;
	isChangingPassword: boolean;
	passwordMessage: string | null;
};

const languageOptions = [
	{ value: "ja", label: "日本語" },
	{ value: "en", label: "English" },
];

export function ProfileView(props: ProfileViewProps) {
	const { values, passwordInput, passwordErrors } = props;
	return (
		<div className="flex flex-col gap-6">
			<PageHeader breadcrumbs={[]} title="プロフィール" />
			<Card
				title="基本"
				footer={
					<div className="flex flex-col items-end gap-2">
						{props.profileMessage === null ? null : (
							<p role="status" className="text-sm text-success">
								{props.profileMessage}
							</p>
						)}
						<Button
							onClick={props.onSaveProfile}
							disabled={props.isSavingProfile}
						>
							{props.isSavingProfile ? "保存中" : "保存"}
						</Button>
					</div>
				}
			>
				<div className="grid gap-4 md:grid-cols-2">
					<TextField
						id="profile-name"
						label="名前"
						autoComplete="name"
						value={values.name}
						onChange={props.onChangeName}
						required
						error={props.nameError}
					/>
					<SelectField
						id="profile-display-language"
						label="表示言語"
						value={values.displayLanguage}
						options={languageOptions}
						onChange={(value) =>
							props.onChangeDisplayLanguage(value === "en" ? "en" : "ja")
						}
					/>
				</div>
			</Card>
			<Card
				title="パスワード"
				footer={
					<div className="flex flex-col items-end gap-2">
						{props.passwordMessage === null ? null : (
							<p role="status" className="text-sm text-success">
								{props.passwordMessage}
							</p>
						)}
						<Button
							onClick={props.onChangePasswordSubmit}
							disabled={props.isChangingPassword}
						>
							{props.isChangingPassword ? "変更中" : "変更"}
						</Button>
					</div>
				}
			>
				<TextField
					id="profile-current-password"
					label="現在"
					type="password"
					autoComplete="current-password"
					value={passwordInput.currentPassword}
					onChange={(value) => props.onChangePassword("currentPassword", value)}
					error={passwordErrors.currentPassword}
				/>
				<TextField
					id="profile-new-password"
					label="新しい"
					type="password"
					autoComplete="new-password"
					value={passwordInput.newPassword}
					onChange={(value) => props.onChangePassword("newPassword", value)}
					error={passwordErrors.newPassword}
				/>
				<TextField
					id="profile-new-password-confirmation"
					label="新しい（確認）"
					type="password"
					autoComplete="new-password"
					value={passwordInput.newPasswordConfirmation}
					onChange={(value) =>
						props.onChangePassword("newPasswordConfirmation", value)
					}
					error={passwordErrors.newPasswordConfirmation}
				/>
			</Card>
		</div>
	);
}
