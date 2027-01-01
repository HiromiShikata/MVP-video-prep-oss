import { Plus } from "lucide-react";
import { Button } from "../../../../components/ui/Button";
import {
	DataTable,
	type DataTableColumn,
} from "../../../../components/ui/DataTable";
import { Dialog } from "../../../../components/ui/Dialog";
import {
	EmptyState,
	ErrorState,
	LoadingState,
} from "../../../../components/ui/StateViews";
import { PageHeader } from "../../../../components/ui/PageHeader";
import { TextField } from "../../../../components/ui/TextField";
import type { ResourceState } from "../../../../api/resourceState";
import { formatLocalDateTime } from "../../../../format/date";
import type { StyleGuide } from "../../../../../../src/domain/entity/styleGuide";

export type StyleGuideCreateState = {
	isOpen: boolean;
	name: string;
	nameError: string | null;
	isSaving: boolean;
	failureMessage: string | null;
};

export type StyleGuideListViewProps = {
	canCreate: boolean;
	state: ResourceState<ReadonlyArray<StyleGuide>>;
	onRetry: () => void;
	create: StyleGuideCreateState;
	onOpenCreate: () => void;
	onCloseCreate: () => void;
	onChangeCreateName: (name: string) => void;
	onSubmitCreate: () => void;
	onOpenStyleGuide: (styleGuideId: string) => void;
};

const columns = (
	onOpenStyleGuide: (styleGuideId: string) => void,
): ReadonlyArray<DataTableColumn<StyleGuide>> => [
	{ key: "name", header: "名前", render: (row) => row.name },
	{
		key: "updatedAt",
		header: "更新日",
		render: (row) => formatLocalDateTime(row.updatedAt),
	},
	{
		key: "action",
		header: "操作",
		align: "end",
		render: (row) => (
			<Button variant="secondary" onClick={() => onOpenStyleGuide(row.id)}>
				開く
			</Button>
		),
	},
];

export function StyleGuideListView({
	canCreate,
	state,
	onRetry,
	create,
	onOpenCreate,
	onCloseCreate,
	onChangeCreateName,
	onSubmitCreate,
	onOpenStyleGuide,
}: StyleGuideListViewProps) {
	const createButton = (
		<Button onClick={onOpenCreate}>
			<Plus aria-hidden="true" size={18} />
			制作基準を作成
		</Button>
	);
	return (
		<div className="flex flex-col gap-6 p-6">
			<PageHeader
				breadcrumbs={[]}
				title="制作基準"
				action={canCreate ? createButton : undefined}
			/>
			{state.status === "loading" ? <LoadingState /> : null}
			{state.status === "failed" ? (
				<ErrorState message={state.message} onRetry={onRetry} />
			) : null}
			{state.status === "loaded" ? (
				<DataTable
					caption="制作基準の一覧"
					columns={columns(onOpenStyleGuide)}
					rows={state.data}
					getRowKey={(row) => row.id}
					emptyState={
						<EmptyState
							title="制作基準はまだありません"
							description="参考動画から、切り抜きの基準を作ります。"
							action={canCreate ? createButton : undefined}
						/>
					}
				/>
			) : null}
			<Dialog
				isOpen={create.isOpen}
				title="制作基準を作成"
				onClose={onCloseCreate}
				footer={
					<>
						<Button variant="secondary" onClick={onCloseCreate}>
							キャンセル
						</Button>
						<Button disabled={create.isSaving} onClick={onSubmitCreate}>
							作成
						</Button>
					</>
				}
			>
				<TextField
					id="style-guide-name"
					label="名前"
					value={create.name}
					onChange={onChangeCreateName}
					required
					disabled={create.isSaving}
					error={create.nameError}
				/>
				{create.failureMessage === null ? null : (
					<p role="alert" className="text-sm text-danger">
						{create.failureMessage}
					</p>
				)}
			</Dialog>
		</div>
	);
}
