import type { ResourceState } from "../../../../api/resourceState";
import { Button } from "../../../../components/ui/Button";
import {
	DataTable,
	type DataTableColumn,
} from "../../../../components/ui/DataTable";
import { PageHeader } from "../../../../components/ui/PageHeader";
import {
	EmptyState,
	ErrorState,
	LoadingState,
} from "../../../../components/ui/StateViews";
import { StatusBadge } from "../../../../components/ui/StatusBadge";
import {
	organizationStatusBadge,
	type OrganizationListItem,
} from "../../domain/organizationListItem";

export type OrganizationListViewProps = {
	state: ResourceState<ReadonlyArray<OrganizationListItem>>;
	canImport: boolean;
	onRetry: () => void;
	onImport: () => void;
};

const columns: ReadonlyArray<DataTableColumn<OrganizationListItem>> = [
	{ key: "name", header: "名前", render: (organization) => organization.name },
	{
		key: "memberCount",
		header: "所属人数",
		render: (organization) => `${organization.memberCount} 人`,
	},
	{
		key: "status",
		header: "状態",
		render: (organization) => {
			const badge = organizationStatusBadge(organization.status);
			return <StatusBadge tone={badge.tone} label={badge.label} />;
		},
	},
];

export function OrganizationListView({
	state,
	canImport,
	onRetry,
	onImport,
}: OrganizationListViewProps) {
	const header = (
		<PageHeader
			breadcrumbs={[{ label: "組織" }]}
			title="組織"
			action={
				canImport ? (
					<Button onClick={onImport}>CSV をインポート</Button>
				) : undefined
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
		</div>
	);
}
