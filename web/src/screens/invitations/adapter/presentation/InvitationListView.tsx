import type { ResourceState } from "../../../../api/resourceState";
import { Button } from "../../../../components/ui/Button";
import {
	DataTable,
	type DataTableColumn,
} from "../../../../components/ui/DataTable";
import { Dialog } from "../../../../components/ui/Dialog";
import { PageHeader } from "../../../../components/ui/PageHeader";
import { SelectField } from "../../../../components/ui/SelectField";
import {
	EmptyState,
	ErrorState,
	LoadingState,
} from "../../../../components/ui/StateViews";
import {
	StatusBadge,
	type StatusTone,
} from "../../../../components/ui/StatusBadge";
import { TextField } from "../../../../components/ui/TextField";
import type {
	InvitationDraft,
	InvitationDraftErrors,
} from "../../domain/invitationListItem";

/** One invitation row, with the names already looked up for display. */
export type InvitationRowView = {
	id: string;
	email: string;
	organizationNames: string;
	roleName: string;
	badgeTone: StatusTone;
	badgeLabel: string;
	expiresLabel: string;
	canCancel: boolean;
};

export type InvitationOptionView = {
	value: string;
	label: string;
};

export type InvitationCreateDialogProps = {
	isOpen: boolean;
	draft: InvitationDraft;
	errors: InvitationDraftErrors;
	roleOptions: ReadonlyArray<InvitationOptionView>;
	organizations: ReadonlyArray<InvitationOptionView>;
	isSaving: boolean;
	saveErrorMessage: string | null;
	onChangeEmail: (value: string) => void;
	onChangeRole: (value: string) => void;
	onToggleOrganization: (organizationId: string) => void;
	onSave: () => void;
	onClose: () => void;
};

export type InvitationLinkView = {
	url: string;
	expiresLabel: string;
};

export type InvitationListViewProps = {
	state: ResourceState<ReadonlyArray<InvitationRowView>>;
	usersHref: string;
	canInvite: boolean;
	actionErrorMessage: string | null;
	create: InvitationCreateDialogProps;
	link: InvitationLinkView | null;
	onRetry: () => void;
	onOpenCreate: () => void;
	onCancelInvitation: (invitationId: string) => void;
	onCopyLink: () => void;
	onCloseLink: () => void;
};

const columns = (
	canCancel: boolean,
	onCancelInvitation: (invitationId: string) => void,
): ReadonlyArray<DataTableColumn<InvitationRowView>> => [
	{ key: "email", header: "メールアドレス", render: (row) => row.email },
	{
		key: "organizations",
		header: "組織",
		render: (row) => row.organizationNames,
	},
	{ key: "role", header: "ロール", render: (row) => row.roleName },
	{
		key: "status",
		header: "状態",
		render: (row) => (
			<StatusBadge tone={row.badgeTone} label={row.badgeLabel} />
		),
	},
	{ key: "expires", header: "期限", render: (row) => row.expiresLabel },
	{
		key: "action",
		header: "操作",
		align: "end",
		render: (row) =>
			canCancel && row.canCancel ? (
				<Button variant="secondary" onClick={() => onCancelInvitation(row.id)}>
					取り消し
				</Button>
			) : null,
	},
];

function CreateDialog({
	isOpen,
	draft,
	errors,
	roleOptions,
	organizations,
	isSaving,
	saveErrorMessage,
	onChangeEmail,
	onChangeRole,
	onToggleOrganization,
	onSave,
	onClose,
}: InvitationCreateDialogProps) {
	return (
		<Dialog
			isOpen={isOpen}
			title="招待を作成"
			onClose={onClose}
			footer={
				<>
					<Button variant="secondary" onClick={onClose}>
						戻る
					</Button>
					<Button onClick={onSave} disabled={isSaving}>
						{isSaving ? "作成中" : "招待リンクを作成"}
					</Button>
				</>
			}
		>
			<TextField
				id="invitation-email"
				label="メールアドレス"
				type="email"
				value={draft.email}
				onChange={onChangeEmail}
				required
				error={errors.email}
			/>
			<SelectField
				id="invitation-role"
				label="ロール"
				value={draft.roleId}
				options={[{ value: "", label: "選ぶ" }, ...roleOptions]}
				onChange={onChangeRole}
				error={errors.roleId}
			/>
			<fieldset className="flex flex-col gap-2">
				<legend className="text-sm font-bold text-foreground">組織</legend>
				{organizations.length === 0 ? (
					<p className="text-sm text-muted-foreground">
						組織はまだありません。
					</p>
				) : (
					organizations.map((organization) => (
						<label
							key={organization.value}
							className="flex items-center gap-2 text-base text-foreground"
						>
							<input
								type="checkbox"
								checked={draft.organizationIds.includes(organization.value)}
								onChange={() => onToggleOrganization(organization.value)}
							/>
							{organization.label}
						</label>
					))
				)}
			</fieldset>
			{saveErrorMessage === null ? null : (
				<p role="alert" className="text-sm text-danger">
					{saveErrorMessage}
				</p>
			)}
		</Dialog>
	);
}

export function InvitationListView({
	state,
	usersHref,
	canInvite,
	actionErrorMessage,
	create,
	link,
	onRetry,
	onOpenCreate,
	onCancelInvitation,
	onCopyLink,
	onCloseLink,
}: InvitationListViewProps) {
	const header = (
		<PageHeader
			breadcrumbs={[
				{ label: "ユーザーと組織", href: usersHref },
				{ label: "招待" },
			]}
			title="招待"
			action={
				canInvite && !create.isOpen ? (
					<Button onClick={onOpenCreate}>招待を作成</Button>
				) : undefined
			}
		/>
	);
	const linkDialog = (
		<Dialog
			isOpen={link !== null}
			title="招待リンク"
			onClose={onCloseLink}
			footer={<Button onClick={onCloseLink}>閉じる</Button>}
		>
			{link === null ? null : (
				<>
					<div className="flex flex-col gap-1">
						<span className="text-sm font-bold text-foreground">URL</span>
						<div className="flex items-center gap-2 rounded-md bg-muted p-3">
							<p className="min-w-0 flex-1 truncate text-sm text-foreground">
								{link.url}
							</p>
							<Button variant="secondary" onClick={onCopyLink}>
								コピー
							</Button>
						</div>
					</div>
					<div className="flex flex-col gap-1">
						<span className="text-sm font-bold text-foreground">期限</span>
						<p className="text-base text-foreground">{link.expiresLabel}</p>
						<p className="text-sm text-muted-foreground">1 回だけ使える</p>
					</div>
				</>
			)}
		</Dialog>
	);
	const createDialog = <CreateDialog {...create} />;
	if (state.status === "loading") {
		return (
			<div className="flex flex-col gap-6">
				{header}
				<LoadingState />
			</div>
		);
	}
	if (state.status === "failed") {
		return (
			<div className="flex flex-col gap-6">
				{header}
				<ErrorState message={state.message} onRetry={onRetry} />
			</div>
		);
	}
	return (
		<div className="flex flex-col gap-6">
			{header}
			{actionErrorMessage === null ? null : (
				<p role="alert" className="text-sm text-danger">
					{actionErrorMessage}
				</p>
			)}
			<DataTable
				caption="招待の一覧"
				columns={columns(canInvite, onCancelInvitation)}
				rows={state.data}
				getRowKey={(row) => row.id}
				emptyState={
					<EmptyState
						title="招待はまだありません"
						description="招待を作成すると、招待リンクが表示されます。"
					/>
				}
			/>
			{createDialog}
			{linkDialog}
		</div>
	);
}
