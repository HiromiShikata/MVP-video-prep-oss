import type { ResourceState } from "../../../../api/resourceState";
import { Button } from "../../../../components/ui/Button";
import {
	DataTable,
	type DataTableColumn,
} from "../../../../components/ui/DataTable";
import { Dialog } from "../../../../components/ui/Dialog";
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
	type TenantUserListItem,
} from "../../domain/tenantUserListItem";

export type TenantUserChangeOption = {
	id: string;
	name: string;
};

export type TenantUserChangeDialogView = {
	userName: string;
	userEmail: string;
	organizationOptions: ReadonlyArray<TenantUserChangeOption>;
	roleOptions: ReadonlyArray<TenantUserChangeOption>;
	selectedOrganizationIds: ReadonlyArray<string>;
	selectedRoleIds: ReadonlyArray<string>;
	errorMessage: string | null;
	isSaving: boolean;
};

export type TenantUserListViewProps = {
	state: ResourceState<ReadonlyArray<TenantUserListItem>>;
	canImport: boolean;
	canInvite: boolean;
	canSuspend: boolean;
	/** The signed-in member: their own row has no stop action. */
	currentUserEmail: string;
	canChange?: boolean;
	suspendTarget: TenantUserListItem | null;
	isSuspending: boolean;
	actionErrorMessage: string | null;
	changeDialog?: TenantUserChangeDialogView | null;
	onRetry: () => void;
	onImport: () => void;
	onInvite: () => void;
	onRequestSuspend: (user: TenantUserListItem) => void;
	onCancelSuspend: () => void;
	onConfirmSuspend: () => void;
	onRequestChange?: (user: TenantUserListItem) => void;
	onCancelChange?: () => void;
	onToggleChangeOrganization?: (organizationId: string) => void;
	onToggleChangeRole?: (roleId: string) => void;
	onSaveChange?: () => void;
	onOpenOrganizations?: () => void;
};

const changeCheckboxes = (
	title: string,
	options: ReadonlyArray<TenantUserChangeOption>,
	selectedIds: ReadonlyArray<string>,
	isSaving: boolean,
	onToggle: (id: string) => void,
) => (
	<fieldset className="flex flex-col gap-2">
		<legend className="text-sm font-bold text-foreground">{title}</legend>
		{options.map((option) => (
			<label
				key={option.id}
				className="flex min-h-10 items-center gap-2 text-base text-foreground"
			>
				<input
					type="checkbox"
					className="size-5"
					checked={selectedIds.includes(option.id)}
					disabled={isSaving}
					onChange={() => onToggle(option.id)}
				/>
				{option.name}
			</label>
		))}
	</fieldset>
);

export function TenantUserListView({
	state,
	canImport,
	canInvite,
	canSuspend,
	currentUserEmail,
	canChange = false,
	suspendTarget,
	isSuspending,
	actionErrorMessage,
	changeDialog = null,
	onRetry,
	onImport,
	onInvite,
	onRequestSuspend,
	onCancelSuspend,
	onConfirmSuspend,
	onRequestChange = () => {},
	onCancelChange = () => {},
	onToggleChangeOrganization = () => {},
	onToggleChangeRole = () => {},
	onSaveChange = () => {},
	onOpenOrganizations = () => {},
}: TenantUserListViewProps) {
	const actions = (
		<div className="flex flex-wrap gap-2">
			<Button variant="secondary" onClick={onOpenOrganizations}>
				組織を見る
			</Button>
			{canImport ? (
				<Button variant="secondary" onClick={onImport}>
					CSV をインポート
				</Button>
			) : null}
			{canInvite ? <Button onClick={onInvite}>招待を作成</Button> : null}
		</div>
	);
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
					{canChange ? (
						<Button variant="secondary" onClick={() => onRequestChange(user)}>
							変更
						</Button>
					) : null}
					{canSuspend &&
					canSuspendTenantUser(user) &&
					user.email !== currentUserEmail ? (
						<Button
							variant="secondary"
							className="border-danger text-danger hover:bg-danger"
							onClick={() => onRequestSuspend(user)}
						>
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
			<Dialog
				isOpen={changeDialog !== null}
				title="ユーザーの組織とロールを変更"
				onClose={onCancelChange}
				footer={
					changeDialog === null ? undefined : (
						<>
							<Button variant="secondary" onClick={onCancelChange}>
								戻る
							</Button>
							<Button disabled={changeDialog.isSaving} onClick={onSaveChange}>
								{changeDialog.isSaving ? "保存中" : "保存"}
							</Button>
						</>
					)
				}
			>
				{changeDialog === null ? null : (
					<>
						<p className="text-base text-foreground">
							{`${changeDialog.userName}（${changeDialog.userEmail}）`}
						</p>
						{changeCheckboxes(
							"所属組織",
							changeDialog.organizationOptions,
							changeDialog.selectedOrganizationIds,
							changeDialog.isSaving,
							onToggleChangeOrganization,
						)}
						{changeCheckboxes(
							"ロール",
							changeDialog.roleOptions,
							changeDialog.selectedRoleIds,
							changeDialog.isSaving,
							onToggleChangeRole,
						)}
						{changeDialog.errorMessage === null ? null : (
							<p role="alert" className="text-sm text-danger">
								{changeDialog.errorMessage}
							</p>
						)}
					</>
				)}
			</Dialog>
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
							variant="secondary"
							className="border-danger text-danger hover:bg-danger"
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
