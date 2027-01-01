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
import {
	organizationStatusBadge,
	type OrganizationListItem,
} from "../../domain/organizationListItem";

export type OrganizationNameDialog =
	{ mode: "create" } | { mode: "rename"; organization: OrganizationListItem };

export type OrganizationListViewProps = {
	state: ResourceState<ReadonlyArray<OrganizationListItem>>;
	canImport: boolean;
	canEdit?: boolean;
	nameDialog?: OrganizationNameDialog | null;
	nameDraft?: string;
	nameErrorMessage?: string | null;
	isSaving?: boolean;
	onRetry: () => void;
	onImport: () => void;
	onRequestCreate?: () => void;
	onRequestRename?: (organization: OrganizationListItem) => void;
	onChangeName?: (name: string) => void;
	onCancelName?: () => void;
	onSaveName?: () => void;
};

const statusColumn: DataTableColumn<OrganizationListItem> = {
	key: "status",
	header: "状態",
	render: (organization) => {
		const badge = organizationStatusBadge(organization.status);
		return <StatusBadge tone={badge.tone} label={badge.label} />;
	},
};

const nameDialogTitle = (dialog: OrganizationNameDialog): string =>
	dialog.mode === "create" ? "組織を作成" : "組織の名前を変更";

export function OrganizationListView({
	state,
	canImport,
	canEdit = false,
	nameDialog = null,
	nameDraft = "",
	nameErrorMessage = null,
	isSaving = false,
	onRetry,
	onImport,
	onRequestCreate = () => {},
	onRequestRename = () => {},
	onChangeName = () => {},
	onCancelName = () => {},
	onSaveName = () => {},
}: OrganizationListViewProps) {
	const columns: ReadonlyArray<DataTableColumn<OrganizationListItem>> = [
		{
			key: "name",
			header: "名前",
			render: (organization) => organization.name,
		},
		{
			key: "memberCount",
			header: "所属人数",
			render: (organization) => `${organization.memberCount} 人`,
		},
		statusColumn,
		{
			key: "rename",
			header: "操作",
			align: "end",
			render: (organization) =>
				canEdit ? (
					<div className="flex justify-end">
						<Button
							variant="secondary"
							onClick={() => onRequestRename(organization)}
						>
							名前を変える
						</Button>
					</div>
				) : null,
		},
	];
	const actions = (
		<div className="flex flex-wrap gap-2">
			{canEdit ? (
				<Button variant="secondary" onClick={onRequestCreate}>
					組織を作る
				</Button>
			) : null}
			{canImport ? <Button onClick={onImport}>CSV をインポート</Button> : null}
		</div>
	);
	const header = (
		<PageHeader
			breadcrumbs={[{ label: "組織" }]}
			title="組織"
			action={canEdit || canImport ? actions : undefined}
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
			<DataTable
				caption="組織の一覧"
				columns={columns}
				rows={state.data}
				getRowKey={(organization) => organization.id}
				emptyState={
					<EmptyState
						title="組織はまだありません"
						description="CSV を取り込むと、組織が作られます。"
					/>
				}
			/>
			<Dialog
				isOpen={nameDialog !== null}
				title={nameDialog === null ? "" : nameDialogTitle(nameDialog)}
				onClose={onCancelName}
				footer={
					<>
						<Button variant="secondary" onClick={onCancelName}>
							戻る
						</Button>
						<Button disabled={isSaving} onClick={onSaveName}>
							{isSaving
								? "保存中"
								: nameDialog?.mode === "rename"
									? "変更する"
									: "作成する"}
						</Button>
					</>
				}
			>
				<TextField
					id="organization-name"
					label="組織の名前"
					value={nameDraft}
					onChange={onChangeName}
					required
					disabled={isSaving}
				/>
				{nameErrorMessage === null ? null : (
					<p role="alert" className="text-sm text-danger">
						{nameErrorMessage}
					</p>
				)}
			</Dialog>
		</div>
	);
}
