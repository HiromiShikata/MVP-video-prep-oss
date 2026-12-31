import { useState } from "react";
import { PRODUCT_NAME } from "../../../../src/domain/product";
import { AuthCard } from "../../components/ui/AuthCard";
import type { SessionState } from "../../session/session";
import {
	LOGIN_REQUIRED_MESSAGE,
	loginFailureMessage,
} from "./domain/loginFailure";
import { LoginForm } from "./adapter/presentation/LoginForm";
import { useSignIn } from "./adapter/repository/useSignIn";

export type LoginScreenProps = {
	onSignedIn: (session: SessionState) => void;
};

export function LoginScreen({ onSignedIn }: LoginScreenProps) {
	const { signIn } = useSignIn();
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string | null>(null);

	const submit = () => {
		if (email.trim() === "" || password === "") {
			setErrorMessage(LOGIN_REQUIRED_MESSAGE);
			return;
		}
		setIsSubmitting(true);
		setErrorMessage(null);
		signIn(email, password).then(
			(session) => onSignedIn(session),
			(error: unknown) => {
				setIsSubmitting(false);
				setErrorMessage(loginFailureMessage(error));
			},
		);
	};

	return (
		<AuthCard productName={PRODUCT_NAME} title="ログイン">
			<LoginForm
				email={email}
				password={password}
				onEmailChange={setEmail}
				onPasswordChange={setPassword}
				onSubmit={submit}
				isSubmitting={isSubmitting}
				errorMessage={errorMessage}
			/>
		</AuthCard>
	);
}
