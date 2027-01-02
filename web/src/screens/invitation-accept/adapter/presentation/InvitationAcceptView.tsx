import { AuthCard } from "../../../../components/ui/AuthCard";
import { Button } from "../../../../components/ui/Button";
import { ErrorState, LoadingState } from "../../../../components/ui/StateViews";
import { TextField } from "../../../../components/ui/TextField";
import type { ResourceState } from "../../../../api/resourceState";
import type {
	InvitationAcceptErrors,
	InvitationAcceptInput,
} from "../../domain/invitationAccept";
import type { InvitationLookup } from "../../domain/invitationAccept";

export type InvitationAcceptViewProps = {
	productName: string;
	lookup: ResourceState<InvitationLookup>;
	onRetry: () => void;
	input: InvitationAcceptInput;
	errors: InvitationAcceptErrors;
	onChangeName: (value: string) => void;
	onChangePassword: (value: string) => void;
	onChangePasswordConfirmation: (value: string) => void;
	onSubmit: () => void;
	isSubmitting: boolean;
	submitErrorMessage: string | null;
};

export function InvitationAcceptView(props: InvitationAcceptViewProps) {
	const { lookup } = props;
	if (lookup.status === "loading") {
		return (
			<AuthCard productName={props.productName} title="招待の受け入れ">
				<LoadingState />
			</AuthCard>
		);
	}
	if (lookup.status === "failed") {
		return (
			<AuthCard productName={props.productName} title="招待の受け入れ">
				<ErrorState message={lookup.message} onRetry={props.onRetry} />
			</AuthCard>
		);
	}
	const { tenant, email } = lookup.data;
	return (
		<AuthCard
			productName={props.productName}
			title="招待の受け入れ"
			action={
				<Button
					type="submit"
					form="invitation-accept-form"
					className="w-full"
					disabled={props.isSubmitting}
				>
					{props.isSubmitting ? "登録中" : "登録"}
				</Button>
			}
		>
			<form
				id="invitation-accept-form"
				className="flex flex-col gap-4"
				noValidate
				onSubmit={(event) => {
					event.preventDefault();
					props.onSubmit();
				}}
			>
				<div className="flex flex-col gap-1">
					<span className="text-sm font-bold text-foreground">テナント</span>
					<span className="text-base text-foreground">{tenant.name}</span>
				</div>
				<div className="flex flex-col gap-1">
					<span className="text-sm font-bold text-foreground">
						メールアドレス
					</span>
					<span className="min-h-10 rounded-md bg-muted px-3 py-2 text-base text-foreground">
						{email}
					</span>
				</div>
				<TextField
					id="invitation-name"
					label="名前"
					autoComplete="name"
					value={props.input.name}
					onChange={props.onChangeName}
					required
					disabled={props.isSubmitting}
					error={props.errors.name}
				/>
				<TextField
					id="invitation-password"
					label="パスワード"
					type="password"
					autoComplete="new-password"
					value={props.input.password}
					onChange={props.onChangePassword}
					required
					disabled={props.isSubmitting}
					error={props.errors.password}
				/>
				<TextField
					id="invitation-password-confirmation"
					label="パスワード（確認）"
					type="password"
					autoComplete="new-password"
					value={props.input.passwordConfirmation}
					onChange={props.onChangePasswordConfirmation}
					required
					disabled={props.isSubmitting}
					error={props.errors.passwordConfirmation}
				/>
				{props.submitErrorMessage === null ? null : (
					<p role="alert" className="text-sm text-danger">
						{props.submitErrorMessage}
					</p>
				)}
			</form>
		</AuthCard>
	);
}
