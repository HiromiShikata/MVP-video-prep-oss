import { Film, Pencil, Upload } from "lucide-react";
import type { ReactNode } from "react";
import type { ResourceState } from "../../../../api/resourceState";
import { Button } from "../../../../components/ui/Button";
import {
	DataTable,
	type DataTableColumn,
} from "../../../../components/ui/DataTable";
import {
	PageHeader,
	type Breadcrumb,
} from "../../../../components/ui/PageHeader";
import {
	StatusBadge,
	type StatusTone,
} from "../../../../components/ui/StatusBadge";
import { Tabs } from "../../../../components/ui/Tabs";
import {
	EmptyState,
	ErrorState,
	LoadingState,
} from "../../../../components/ui/StateViews";
import { formatTimecode } from "../../../../format/timecode";
import type { StyleGuide } from "../../../../../../src/domain/entity/styleGuide";
import type { StyleGuideReferenceVideo } from "../../../../../../src/domain/entity/styleGuideReferenceVideo";
import type { StyleGuideRule } from "../../../../../../src/domain/entity/styleGuideRule";
import {
	buildStyleRuleRows,
	describeStyleRuleValue,
	type StyleRuleRow,
} from "../../domain/styleRuleRows";

export type StyleGuideDetailTab = "rules" | "reference-videos";

export type StyleGuideDetailViewProps = {
	canEdit: boolean;
	guide: ResourceState<StyleGuide>;
	rules: ResourceState<ReadonlyArray<StyleGuideRule>>;
	referenceVideos: ResourceState<ReadonlyArray<StyleGuideReferenceVideo>>;
	tab: StyleGuideDetailTab;
	breadcrumbs: ReadonlyArray<Breadcrumb>;
	onSelectTab: (tab: StyleGuideDetailTab) => void;
	onRetry: () => void;
	onEdit: () => void;
	onRegisterReferenceVideo: () => void;
};

const ruleStatus = (
	rule: StyleGuideRule | null,
): { tone: StatusTone; label: string } => {
	if (rule === null) {
		return { tone: "neutral", label: "—" };
	}
	return rule.status === "confirmed"
		? { tone: "success", label: "確定" }
		: { tone: "pending", label: "案" };
};

const ruleColumns = (
	onEdit: (() => void) | null,
): ReadonlyArray<DataTableColumn<StyleRuleRow>> => [
	{ key: "label", header: "項目", render: (row) => row.label },
	{
		key: "value",
		header: "値",
		render: (row) =>
			row.rule === null ? "—" : describeStyleRuleValue(row.rule.value),
	},
	{
		key: "status",
		header: "状態",
		render: (row) => {
			const status = ruleStatus(row.rule);
			return <StatusBadge tone={status.tone} label={status.label} />;
		},
	},
	{
		key: "action",
		header: "操作",
		align: "end",
		render: () =>
			onEdit === null ? null : (
				<Button variant="secondary" onClick={onEdit}>
					<Pencil aria-hidden="true" size={16} />
					項目を編集
				</Button>
			),
	},
];

const referenceVideoColumns: ReadonlyArray<
	DataTableColumn<StyleGuideReferenceVideo>
> = [
	{ key: "kind", header: "種類", render: () => "完成版" },
	{
		key: "duration",
		header: "尺",
		render: (row) => formatTimecode(row.durationSeconds),
	},
	{
		key: "fileName",
		header: "ファイル名",
		render: (row) => row.fileName ?? "—",
	},
];

const tabItems = [
	{ key: "rules", label: "項目" },
	{ key: "reference-videos", label: "参考動画" },
];

const DataArea = <T,>({
	state,
	onRetry,
	render,
}: {
	state: ResourceState<T>;
	onRetry: () => void;
	render: (data: T) => ReactNode;
}) => {
	if (state.status === "loading") {
		return <LoadingState />;
	}
	if (state.status === "failed") {
		return <ErrorState message={state.message} onRetry={onRetry} />;
	}
	return <>{render(state.data)}</>;
};

export function StyleGuideDetailView({
	canEdit,
	guide,
	rules,
	referenceVideos,
	tab,
	breadcrumbs,
	onSelectTab,
	onRetry,
	onEdit,
	onRegisterReferenceVideo,
}: StyleGuideDetailViewProps) {
	const title = guide.status === "loaded" ? guide.data.name : "制作基準の詳細";
	const action = !canEdit ? null : tab === "rules" ? (
		<Button onClick={onEdit}>
			<Pencil aria-hidden="true" size={18} />
			編集
		</Button>
	) : (
		<Button onClick={onRegisterReferenceVideo}>
			<Upload aria-hidden="true" size={18} />
			参考動画を登録
		</Button>
	);
	return (
		<div className="flex flex-col gap-6">
			<PageHeader breadcrumbs={breadcrumbs} title={title} action={action} />
			<Tabs
				label="制作基準の項目"
				items={tabItems}
				selectedKey={tab}
				onSelect={(key) => onSelectTab(key as StyleGuideDetailTab)}
			/>
			{tab === "rules" ? (
				<DataArea
					state={rules}
					onRetry={onRetry}
					render={(data) =>
						data.length === 0 ? (
							<div className="rounded-lg border border-dashed border-border">
								<EmptyState
									title="項目がありません"
									action={
										canEdit ? (
											<div className="flex flex-wrap justify-center gap-3">
												<Button onClick={onRegisterReferenceVideo}>
													<Film aria-hidden="true" size={18} />
													参考動画を登録
												</Button>
												<Button variant="secondary" onClick={onEdit}>
													<Pencil aria-hidden="true" size={16} />
													項目を入力
												</Button>
											</div>
										) : undefined
									}
								/>
							</div>
						) : (
							<DataTable
								caption="制作基準の項目"
								columns={ruleColumns(canEdit ? onEdit : null)}
								rows={buildStyleRuleRows(data)}
								getRowKey={(row) => row.itemCode}
								emptyState={null}
							/>
						)
					}
				/>
			) : (
				<DataArea
					state={referenceVideos}
					onRetry={onRetry}
					render={(data) =>
						data.length === 0 ? (
							<div className="rounded-lg border border-dashed border-border">
								<EmptyState
									title="参考動画がありません"
									action={
										canEdit ? (
											<Button onClick={onRegisterReferenceVideo}>
												<Film aria-hidden="true" size={18} />
												参考動画を登録
											</Button>
										) : undefined
									}
								/>
							</div>
						) : (
							<DataTable
								caption="参考動画の一覧"
								columns={referenceVideoColumns}
								rows={data}
								getRowKey={(row) => row.id}
								emptyState={null}
							/>
						)
					}
				/>
			)}
		</div>
	);
}
