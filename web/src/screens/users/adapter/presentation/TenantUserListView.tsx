import type { ResourceState } from "../../../../api/resourceState";
import { Button } from "../../../../components/ui/Button";
import {
	DataTable,
	type DataTableColumn,
} from "../../../../components/ui/DataTable";
import { Dialog } from "../../../../components/ui/Dialog";
import {
	OptionCheckboxes,
	type OptionCheckboxItem,
} from "../../../../components/ui/OptionCheckboxes";
import { PageHeader } from "../../../../components/ui/PageHeader";
import {
	EmptyState,
	ErrorState,
	LoadingState,
} from "../../../../components/ui/StateViews";
import { StatusBadge } from "../../../../components/ui/StatusBadge";
import { listCellText } from "../../../../format/listCell";
import {
	canSuspendTenantUser,
	membershipStatusBadge,
	type TenantUserEditDraft,
	type TenantUserListItem,
} from "../../domain/tenantUserListItem";

export type TenantUserEditView = {
	target: TenantUserListItem;
	draft: TenantUserEditDraft;
	organizationOptions: ReadonlyArray<OptionCheckboxItem>;
	roleOptions: ReadonlyArray<OptionCheckboxItem>;
	isSaving: boolean;
	errorMessage: string | null;
};

export type TenantUserListViewProps = {
	state: ResourceState<ReadonlyArray<TenantUserListItem>>;
	canImport: boolean;
	canInvite: boolean;
	canEdit: boolean;
	canSuspend: boolean;
	suspendTarget: TenantUserListItem | null;
	isSuspending: boolean;
	actionErrorMessage: string | null;
	edit: TenantUserEditView | null;
	onRetry: () => void;
	onImport: () => void;
	onInvite: () => void;
	onRequestEdit: (user: TenantUserListItem) => void;
	onCancelEdit: () => void;
	onToggleEditOrganization: (id: string) => void;
	onToggleEditRole: (id: string) => void;
	onConfirmEdit: () => void;
	onRequestSuspend: (user: TenantUserListItem) => void;
	onCancelSuspend: () => void;
	onConfirmSuspend: () => void;
};

function EditDialog({
	edit,
	onCancel,
	onToggleOrganization,
	onToggleRole,
	onConfirm,
}: {
	edit: TenantUserEditView;
	onCancel: () => void;
	onToggleOrganization: (id: string) => void;
	onToggleRole: (id: string) => void;
	onConfirm: () => void;
}) {
	return (
		<Dialog
			isOpen
			title="組織とロールを変更"
			onClose={onCancel}
			footer={
				<>
					<Button variant="secondary" onClick={onCancel}>
						戻る
					</Button>
					<Button onClick={onConfirm} disabled={edit.isSaving}>
						{edit.isSaving ? "保存中" : "保存"}
					</Button>
				</>
			}
		>
			<div className="flex flex-col gap-4">
				<p className="text-base text-foreground">
					{edit.target.name}（{edit.target.email}）
				</p>
				<OptionCheckboxes
					legend="組織"
					options={edit.organizationOptions}
					selectedIds={edit.draft.organizationIds}
					onToggle={onToggleOrganization}
					emptyMessage="組織はまだありません。"
					disabled={edit.isSaving}
				/>
				<OptionCheckboxes
					legend="ロール"
					options={edit.roleOptions}
					selectedIds={edit.draft.roleIds}
					onToggle={onToggleRole}
					emptyMessage="ロールはまだありません。"
					disabled={edit.isSaving}
				/>
				{edit.errorMessage === null ? null : (
					<p role="alert" className="text-sm text-danger">
						{edit.errorMessage}
					</p>
				)}
			</div>
		</Dialog>
	);
}

export function TenantUserListView({
	state,
	canImport,
	canInvite,
	canEdit,
	canSuspend,
	suspendTarget,
	isSuspending,
	actionErrorMessage,
	edit,
	onRetry,
	onImport,
	onInvite,
	onRequestEdit,
	onCancelEdit,
	onToggleEditOrganization,
	onToggleEditRole,
	onConfirmEdit,
	onRequestSuspend,
	onCancelSuspend,
	onConfirmSuspend,
}: TenantUserListViewProps) {
	const actions =
		canImport || canInvite ? (
			<div className="flex flex-wrap gap-2">
				{canImport ? (
					<Button variant="secondary" onClick={onImport}>
						CSV をインポート
					</Button>
				) : null}
				{canInvite ? <Button onClick={onInvite}>招待を作成</Button> : null}
			</div>
		) : undefined;
	const header = (
		<PageHeader
			breadcrumbs={[{ label: "ユーザーと組織" }]}
			title="ユーザーと組織"
			action={actions}
		/>
	);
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
	const columns: ReadonlyArray<DataTableColumn<TenantUserListItem>> = [
		{ key: "name", header: "名前", render: (user) => user.name },
		{ key: "email", header: "メールアドレス", render: (user) => user.email },
		{
			key: "organizations",
			header: "組織",
			render: (user) => listCellText(user.organizationNames),
		},
		{
			key: "roles",
			header: "ロール",
			render: (user) => listCellText(user.roleNames),
		},
		{
			key: "status",
			header: "状態",
			render: (user) => {
				const badge = membershipStatusBadge(user.status);
				return <StatusBadge tone={badge.tone} label={badge.label} />;
			},
		},
		{
			key: "action",
			header: "操作",
			align: "end",
			render: (user) => (
				<div className="flex flex-wrap justify-end gap-2">
					{canEdit ? (
						<Button variant="secondary" onClick={() => onRequestEdit(user)}>
							組織とロール
						</Button>
					) : null}
					{canSuspend && canSuspendTenantUser(user) ? (
						<Button variant="secondary" onClick={() => onRequestSuspend(user)}>
							停止
						</Button>
					) : null}
				</div>
			),
		},
	];
	return (
		<div className="flex flex-col gap-6">
			{header}
			{actionErrorMessage === null ? null : (
				<p role="alert" className="text-sm text-danger">
					{actionErrorMessage}
				</p>
			)}
			<DataTable
				caption="ユーザーと組織の一覧"
				columns={columns}
				rows={state.data}
				getRowKey={(user) => user.id}
				emptyState={
					<EmptyState
						title="ユーザーはまだいません"
						description="CSV を取り込むか、招待を作成して追加します。"
					/>
				}
			/>
			{edit === null ? null : (
				<EditDialog
					edit={edit}
					onCancel={onCancelEdit}
					onToggleOrganization={onToggleEditOrganization}
					onToggleRole={onToggleEditRole}
					onConfirm={onConfirmEdit}
				/>
			)}
			<Dialog
				isOpen={suspendTarget !== null}
				title="ユーザーを停止しますか"
				onClose={onCancelSuspend}
				footer={
					<>
						<Button variant="secondary" onClick={onCancelSuspend}>
							戻る
						</Button>
						<Button
							variant="danger"
							onClick={onConfirmSuspend}
							disabled={isSuspending}
						>
							{isSuspending ? "停止中" : "停止する"}
						</Button>
					</>
				}
			>
				<p className="text-base text-foreground">
					{suspendTarget?.name}（{suspendTarget?.email}）は、停止すると画面と
					API を使えなくなります。
				</p>
			</Dialog>
		</div>
	);
}
