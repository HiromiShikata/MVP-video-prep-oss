import type { ResourceState } from "../../../../api/resourceState";
import { Button } from "../../../../components/ui/Button";
import {
	DataTable,
	type DataTableColumn,
} from "../../../../components/ui/DataTable";
import { Dialog } from "../../../../components/ui/Dialog";
import { PageHeader } from "../../../../components/ui/PageHeader";
import { TextField } from "../../../../components/ui/TextField";
import {
	EmptyState,
	ErrorState,
	LoadingState,
} from "../../../../components/ui/StateViews";
import { EMPTY_CELL_LABEL } from "../../../../format/listCell";
import { roleKindLabel, type RoleListItem } from "../../domain/roleListItem";

export type RoleCreateDialogProps = {
	isOpen: boolean;
	name: string;
	error: string | null;
	isSaving: boolean;
	saveErrorMessage: string | null;
	onChangeName: (value: string) => void;
	onSave: () => void;
	onClose: () => void;
};

export type RoleListViewProps = {
	state: ResourceState<ReadonlyArray<RoleListItem>>;
	canCreate: boolean;
	create: RoleCreateDialogProps;
	onRetry: () => void;
	onOpenCreate: () => void;
	onOpenRole: (roleId: string) => void;
};

const columns = (
	onOpenRole: (roleId: string) => void,
): ReadonlyArray<DataTableColumn<RoleListItem>> => [
	{ key: "name", header: "ロール", render: (role) => role.name },
	{
		key: "memberCount",
		header: "人数",
		render: (role) =>
			role.memberCount === null ? EMPTY_CELL_LABEL : `${role.memberCount} 人`,
	},
	{
		key: "kind",
		header: "区分",
		render: (role) => roleKindLabel(role.kind),
	},
	{
		key: "action",
		header: "操作",
		align: "end",
		render: (role) => (
			<Button variant="secondary" onClick={() => onOpenRole(role.id)}>
				詳細
			</Button>
		),
	},
];

export function RoleListView({
	state,
	canCreate,
	create,
	onRetry,
	onOpenCreate,
	onOpenRole,
}: RoleListViewProps) {
	const header = (
		<PageHeader
			breadcrumbs={[{ label: "ロールと権限" }]}
			title="ロールと権限"
			action={
				canCreate ? (
					<Button onClick={onOpenCreate}>+ ロールを作成</Button>
				) : undefined
			}
		/>
	);
	const createDialog = (
		<Dialog
			isOpen={create.isOpen}
			title="ロールを作成"
			onClose={create.onClose}
			footer={
				<>
					<Button variant="secondary" onClick={create.onClose}>
						戻る
					</Button>
					<Button onClick={create.onSave} disabled={create.isSaving}>
						{create.isSaving ? "作成中" : "作成"}
					</Button>
				</>
			}
		>
			<TextField
				id="role-name"
				label="名前"
				value={create.name}
				onChange={create.onChangeName}
				required
				error={create.error}
			/>
			{create.saveErrorMessage === null ? null : (
				<p role="alert" className="text-sm text-danger">
					{create.saveErrorMessage}
				</p>
			)}
		</Dialog>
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
			<DataTable
				caption="ロールの一覧"
				columns={columns(onOpenRole)}
				rows={state.data}
				getRowKey={(role) => role.id}
				emptyState={
					<EmptyState
						title="ロールはまだありません"
						description="ロールを作成し、権限と見られる範囲を割り当てます。"
					/>
				}
			/>
			{createDialog}
		</div>
	);
}
