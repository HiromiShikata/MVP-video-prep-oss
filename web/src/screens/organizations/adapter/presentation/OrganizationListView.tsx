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
import { TextField } from "../../../../components/ui/TextField";
import { EMPTY_CELL_LABEL } from "../../../../format/listCell";
import {
	organizationStatusBadge,
	type OrganizationListItem,
} from "../../domain/organizationListItem";

/** The create or rename dialog. `target` is null when creating. */
export type OrganizationNameDialogView = {
	mode: "create" | "rename";
	target: OrganizationListItem | null;
	name: string;
	isSaving: boolean;
	errorMessage: string | null;
};

export type OrganizationListViewProps = {
	state: ResourceState<ReadonlyArray<OrganizationListItem>>;
	canImport: boolean;
	canManage: boolean;
	canSuspend: boolean;
	nameDialog: OrganizationNameDialogView | null;
	suspendTarget: OrganizationListItem | null;
	isSuspending: boolean;
	actionErrorMessage: string | null;
	onRetry: () => void;
	onImport: () => void;
	onRequestCreate: () => void;
	onRequestRename: (organization: OrganizationListItem) => void;
	onRequestSuspend: (organization: OrganizationListItem) => void;
	onActivate: (organization: OrganizationListItem) => void;
	onChangeNameDialog: (name: string) => void;
	onCancelNameDialog: () => void;
	onConfirmNameDialog: () => void;
	onCancelSuspend: () => void;
	onConfirmSuspend: () => void;
};

const columns = (
	canSuspend: boolean,
	canManage: boolean,
	onRequestRename: (organization: OrganizationListItem) => void,
	onRequestSuspend: (organization: OrganizationListItem) => void,
	onActivate: (organization: OrganizationListItem) => void,
): ReadonlyArray<DataTableColumn<OrganizationListItem>> => [
	{ key: "name", header: "名前", render: (organization) => organization.name },
	{
		key: "memberCount",
		header: "所属人数",
		render: (organization) =>
			organization.memberCount === null
				? EMPTY_CELL_LABEL
				: `${organization.memberCount} 人`,
	},
	{
		key: "status",
		header: "状態",
		render: (organization) => {
			const badge = organizationStatusBadge(organization.status);
			return <StatusBadge tone={badge.tone} label={badge.label} />;
		},
	},
	{
		key: "actions",
		header: "操作",
		render: (organization) => (
			<div className="flex flex-wrap gap-2">
				{canManage ? (
					<Button
						variant="secondary"
						onClick={() => onRequestRename(organization)}
					>
						名前を変更
					</Button>
				) : null}
				{canSuspend && organization.status === "active" ? (
					<Button
						variant="secondary"
						onClick={() => onRequestSuspend(organization)}
					>
						停止
					</Button>
				) : null}
				{canSuspend && organization.status === "suspended" ? (
					<Button variant="secondary" onClick={() => onActivate(organization)}>
						有効にする
					</Button>
				) : null}
			</div>
		),
	},
];

function NameDialog({
	dialog,
	onChange,
	onCancel,
	onConfirm,
}: {
	dialog: OrganizationNameDialogView;
	onChange: (name: string) => void;
	onCancel: () => void;
	onConfirm: () => void;
}) {
	const isCreate = dialog.mode === "create";
	return (
		<Dialog
			isOpen
			title={isCreate ? "組織を作成" : "組織の名前を変更"}
			onClose={onCancel}
			footer={
				<>
					<Button variant="secondary" onClick={onCancel}>
						戻る
					</Button>
					<Button onClick={onConfirm} disabled={dialog.isSaving}>
						{dialog.isSaving ? "保存中" : "保存"}
					</Button>
				</>
			}
		>
			<div className="flex flex-col gap-4">
				<TextField
					id="organization-name"
					label="組織の名前"
					value={dialog.name}
					onChange={onChange}
					required
					disabled={dialog.isSaving}
					error={dialog.errorMessage}
				/>
			</div>
		</Dialog>
	);
}

export function OrganizationListView({
	state,
	canImport,
	canManage,
	canSuspend,
	nameDialog,
	suspendTarget,
	isSuspending,
	actionErrorMessage,
	onRetry,
	onImport,
	onRequestCreate,
	onRequestRename,
	onRequestSuspend,
	onActivate,
	onChangeNameDialog,
	onCancelNameDialog,
	onConfirmNameDialog,
	onCancelSuspend,
	onConfirmSuspend,
}: OrganizationListViewProps) {
	const header = (
		<PageHeader
			breadcrumbs={[{ label: "組織" }]}
			title="組織"
			action={
				<div className="flex flex-wrap gap-2">
					{canImport ? (
						<Button variant="secondary" onClick={onImport}>
							CSV をインポート
						</Button>
					) : null}
					{canManage ? (
						<Button onClick={onRequestCreate}>組織を作成</Button>
					) : null}
				</div>
			}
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
	return (
		<div className="flex flex-col gap-6">
			{header}
			{actionErrorMessage === null ? null : (
				<p role="alert" className="text-sm text-danger">
					{actionErrorMessage}
				</p>
			)}
			<DataTable
				caption="組織の一覧"
				columns={columns(
					canSuspend,
					canManage,
					onRequestRename,
					onRequestSuspend,
					onActivate,
				)}
				rows={state.data}
				getRowKey={(organization) => organization.id}
				emptyState={
					<EmptyState
						title="組織はまだありません"
						description="組織を作成するか、CSV を取り込んで追加します。"
					/>
				}
			/>
			{nameDialog === null ? null : (
				<NameDialog
					dialog={nameDialog}
					onChange={onChangeNameDialog}
					onCancel={onCancelNameDialog}
					onConfirm={onConfirmNameDialog}
				/>
			)}
			<Dialog
				isOpen={suspendTarget !== null}
				title="組織を停止しますか"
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
					{suspendTarget?.name}{" "}
					を停止します。所属するユーザーは、この組織の権限を使えなくなります。
				</p>
			</Dialog>
		</div>
	);
}
