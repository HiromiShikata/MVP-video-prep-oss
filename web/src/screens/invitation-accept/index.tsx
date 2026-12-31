import { useCallback, useEffect, useState } from "react";
import { ApiError } from "../../api/apiClient";
import { PRODUCT_NAME } from "../../../../src/domain/product";
import type { SessionState } from "../../session/session";
import type { ResourceState } from "../../api/resourceState";
import {
	hasInvitationAcceptErrors,
	invitationUnusableMessage,
	validateInvitationAccept,
	type InvitationAcceptErrors,
	type InvitationAcceptInput,
	type InvitationLookup,
} from "./domain/invitationAccept";
import { InvitationAcceptView } from "./adapter/presentation/InvitationAcceptView";
import { useInvitationAccept } from "./adapter/repository/useInvitationAccept";

export type InvitationAcceptScreenProps = {
	token: string | null;
	onAccepted: (session: SessionState) => void;
};

const NO_ERRORS: InvitationAcceptErrors = {
	name: null,
	password: null,
	passwordConfirmation: null,
};

const acceptFailureMessage = (error: unknown): string =>
	error instanceof ApiError && error.status === 0
		? "通信できませんでした。時間をおいて再度お試しください。"
		: "登録できませんでした。入力内容を確認して再度お試しください。";

export function InvitationAcceptScreen({
	token,
	onAccepted,
}: InvitationAcceptScreenProps) {
	const { lookupInvitation, acceptInvitation } = useInvitationAccept();
	const [lookup, setLookup] = useState<ResourceState<InvitationLookup>>({
		status: "loading",
	});
	const [input, setInput] = useState<InvitationAcceptInput>({
		name: "",
		password: "",
		passwordConfirmation: "",
	});
	const [errors, setErrors] = useState<InvitationAcceptErrors>(NO_ERRORS);
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [submitErrorMessage, setSubmitErrorMessage] = useState<string | null>(
		null,
	);

	const loadLookup = useCallback(
		(invitationToken: string | null) => {
			if (invitationToken === null) {
				setLookup({
					status: "failed",
					message: invitationUnusableMessage(null),
				});
				return;
			}
			setLookup({ status: "loading" });
			lookupInvitation(invitationToken).then(
				(data) => setLookup({ status: "loaded", data }),
				(error: unknown) =>
					setLookup({
						status: "failed",
						message: invitationUnusableMessage(error),
					}),
			);
		},
		[lookupInvitation],
	);

	useEffect(() => {
		loadLookup(token);
	}, [token, loadLookup]);

	const submit = () => {
		const nextErrors = validateInvitationAccept(input);
		setErrors(nextErrors);
		if (token === null || hasInvitationAcceptErrors(nextErrors)) {
			return;
		}
		setIsSubmitting(true);
		setSubmitErrorMessage(null);
		acceptInvitation(token, input.name, input.password).then(
			(session) => onAccepted(session),
			(error: unknown) => {
				setIsSubmitting(false);
				setSubmitErrorMessage(acceptFailureMessage(error));
			},
		);
	};

	return (
		<InvitationAcceptView
			productName={PRODUCT_NAME}
			lookup={lookup}
			onRetry={() => loadLookup(token)}
			input={input}
			errors={errors}
			onChangeName={(name) => setInput((current) => ({ ...current, name }))}
			onChangePassword={(password) =>
				setInput((current) => ({ ...current, password }))
			}
			onChangePasswordConfirmation={(passwordConfirmation) =>
				setInput((current) => ({ ...current, passwordConfirmation }))
			}
			onSubmit={submit}
			isSubmitting={isSubmitting}
			submitErrorMessage={submitErrorMessage}
		/>
	);
}
