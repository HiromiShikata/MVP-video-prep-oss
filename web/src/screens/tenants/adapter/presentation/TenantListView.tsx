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
import type { ResourceState } from "../../../../api/resourceState";
import {
	tenantStatusBadge,
	type TenantListItem,
} from "../../domain/tenantListItem";

export type TenantListViewProps = {
	state: ResourceState<ReadonlyArray<TenantListItem>>;
	onRetry: () => void;
	onCreate: () => void;
	onOpenTenant: (tenantId: string) => void;
};

export function TenantListView({
	state,
	onRetry,
	onCreate,
	onOpenTenant,
}: TenantListViewProps) {
	const header = (
		<PageHeader
			breadcrumbs={[{ label: "テナント" }]}
			title="テナント"
			action={<Button onClick={onCreate}>+ テナントを作成</Button>}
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
	const columns: ReadonlyArray<DataTableColumn<TenantListItem>> = [
		{ key: "name", header: "名前", render: (tenant) => tenant.name },
		{
			key: "status",
			header: "状態",
			render: (tenant) => {
				const badge = tenantStatusBadge(tenant.status);
				return <StatusBadge tone={badge.tone} label={badge.label} />;
			},
		},
		{
			key: "action",
			header: "操作",
			align: "end",
			render: (tenant) => (
				<Button variant="secondary" onClick={() => onOpenTenant(tenant.id)}>
					切り替え
				</Button>
			),
		},
	];
	return (
		<div className="flex flex-col gap-6">
			{header}
			<DataTable
				caption="テナント一覧"
				columns={columns}
				rows={state.data}
				getRowKey={(tenant) => tenant.id}
				emptyState={
					<EmptyState
						title="テナントはまだありません"
						description="テナントを作成すると、Owner への招待リンクが作られます。"
					/>
				}
			/>
		</div>
	);
}
