import { Button } from "../../../../components/ui/Button";
import { TextField } from "../../../../components/ui/TextField";

export type LoginFormProps = {
	email: string;
	password: string;
	onEmailChange: (value: string) => void;
	onPasswordChange: (value: string) => void;
	onSubmit: () => void;
	isSubmitting: boolean;
	errorMessage: string | null;
};

export function LoginForm({
	email,
	password,
	onEmailChange,
	onPasswordChange,
	onSubmit,
	isSubmitting,
	errorMessage,
}: LoginFormProps) {
	return (
		<form
			className="flex flex-col gap-4"
			noValidate
			onSubmit={(event) => {
				event.preventDefault();
				onSubmit();
			}}
		>
			<TextField
				id="login-email"
				label="メールアドレス"
				type="email"
				autoComplete="username"
				value={email}
				onChange={onEmailChange}
				required
				disabled={isSubmitting}
			/>
			<TextField
				id="login-password"
				label="パスワード"
				type="password"
				autoComplete="current-password"
				value={password}
				onChange={onPasswordChange}
				required
				disabled={isSubmitting}
			/>
			{errorMessage === null ? null : (
				<p role="alert" className="text-sm text-danger">
					{errorMessage}
				</p>
			)}
			<Button type="submit" className="w-full" disabled={isSubmitting}>
				{isSubmitting ? "ログイン中" : "ログイン"}
			</Button>
		</form>
	);
}
