import type { ResourceState } from "../../../../api/resourceState";
import { Button } from "../../../../components/ui/Button";
import { Card } from "../../../../components/ui/Card";
import {
	DataTable,
	type DataTableColumn,
} from "../../../../components/ui/DataTable";
import { Dialog } from "../../../../components/ui/Dialog";
import { PageHeader } from "../../../../components/ui/PageHeader";
import { ErrorState, LoadingState } from "../../../../components/ui/StateViews";
import { TextField } from "../../../../components/ui/TextField";
import {
	permissionDefinitions,
	type PermissionCode,
	type PermissionOperation,
	type VisibleScope,
} from "../../../../../../src/domain/entity/permission";
import {
	operationLabelOf,
	permissionLabelOf,
	SCOPE_NOT_CHOSEN_LABEL,
	visibleScopeLabelOf,
	type RolePermissionDraft,
} from "../../domain/roleDraft";
import {
	showsOrganizationPicker,
	type OrganizationOption,
} from "../../domain/roleOrganizationScope";
import { RoleOrganizationScopePicker } from "./RoleOrganizationScopePicker";

export type RoleEditorView = {
	listHref: string;
	roleName: string;
	memberCount: number;
	isFixed: boolean;
	canEdit: boolean;
	canDelete: boolean;
	name: string;
	nameError: string | null;
	drafts: ReadonlyArray<RolePermissionDraft>;
	permissionErrors: Partial<Record<PermissionCode, string>>;
	isSaving: boolean;
	saveErrorMessage: string | null;
	isConfirmingDelete: boolean;
	isDeleting: boolean;
	deleteErrorMessage: string | null;
	onChangeName: (value: string) => void;
	onToggleOperation: (
		code: PermissionCode,
		operation: PermissionOperation,
	) => void;
	onChangeScope: (code: PermissionCode, scope: VisibleScope | null) => void;
	onSave: () => void;
	onRequestDelete: () => void;
	onCancelDelete: () => void;
	onConfirmDelete: () => void;
	organizations: ReadonlyArray<OrganizationOption>;
	selectedOrganizationIds: ReadonlyArray<string>;
	organizationErrorMessage: string | null;
	onToggleOrganization: (organizationId: string) => void;
};

export type RoleDetailViewProps = {
	listHref: string;
	state: ResourceState<RoleEditorView>;
	onRetry: () => void;
};

/** The range shown as text when a permission has only one range. */
const fixedScopeLabelOf = (scope: VisibleScope): string =>
	scope === "tenant" ? "テナント全体" : visibleScopeLabelOf[scope];

function PermissionTable({ editor }: { editor: RoleEditorView }) {
	const columns: ReadonlyArray<DataTableColumn<RolePermissionDraft>> = [
		{
			key: "permission",
			header: "権限の範囲",
			render: (draft) => permissionLabelOf[draft.permissionCode],
		},
		{
			key: "operations",
			header: "操作",
			render: (draft) => (
				<div className="flex flex-wrap gap-2">
					{permissionDefinitions[draft.permissionCode].operations.map(
						(operation) =>
							editor.canEdit ? (
								<label
									key={operation}
									className="inline-flex min-h-10 items-center gap-2 rounded-md border border-border bg-background px-3 text-base text-foreground"
								>
									<input
										type="checkbox"
										checked={draft.operations.includes(operation)}
										onChange={() =>
											editor.onToggleOperation(draft.permissionCode, operation)
										}
									/>
									{operationLabelOf[operation]}
								</label>
							) : (
								<span
									key={operation}
									className={`inline-flex min-h-10 items-center rounded-md border border-border bg-background px-3 text-base ${
										draft.operations.includes(operation)
											? "font-bold text-foreground"
											: "text-muted-foreground"
									}`}
								>
									{operationLabelOf[operation]}
								</span>
							),
					)}
				</div>
			),
		},
		{
			key: "scope",
			header: "見られる範囲",
			render: (draft) => {
				const scopes =
					permissionDefinitions[draft.permissionCode].visibleScopes;
				if (scopes.length === 1) {
					return fixedScopeLabelOf(scopes[0] ?? "tenant");
				}
				return (
					<select
						aria-label={`${permissionLabelOf[draft.permissionCode]}の見られる範囲`}
						value={draft.visibleScope ?? ""}
						disabled={!editor.canEdit}
						className="min-h-10 w-full rounded-md border border-border bg-background px-3 text-base text-foreground disabled:opacity-60"
						onChange={(event) =>
							editor.onChangeScope(
								draft.permissionCode,
								event.target.value === ""
									? null
									: (event.target.value as VisibleScope),
							)
						}
					>
						<option value="">{SCOPE_NOT_CHOSEN_LABEL}</option>
						{scopes.map((scope) => (
							<option key={scope} value={scope}>
								{visibleScopeLabelOf[scope]}
							</option>
						))}
					</select>
				);
			},
		},
	];
	return (
		<div className="flex flex-col gap-3">
			<DataTable
				caption="権限の範囲の一覧"
				columns={columns}
				rows={editor.drafts}
				getRowKey={(draft) => draft.permissionCode}
				emptyState={null}
			/>
			{Object.entries(editor.permissionErrors).map(([code, message]) => (
				<p key={code} role="alert" className="text-sm text-danger">
					{permissionLabelOf[code as PermissionCode]}: {message}
				</p>
			))}
		</div>
	);
}

function RoleEditor({ editor }: { editor: RoleEditorView }) {
	const actions =
		editor.canEdit || editor.canDelete ? (
			<div className="flex flex-wrap gap-2">
				{editor.canDelete ? (
					<Button
						variant="secondary"
						className="border-danger text-danger hover:bg-danger"
						onClick={editor.onRequestDelete}
					>
						削除
					</Button>
				) : null}
				{editor.canEdit ? (
					<Button onClick={editor.onSave} disabled={editor.isSaving}>
						{editor.isSaving ? "保存中" : "保存"}
					</Button>
				) : null}
			</div>
		) : undefined;
	return (
		<div className="flex flex-col gap-6">
			<PageHeader
				breadcrumbs={[
					{ label: "ロールと権限", href: editor.listHref },
					{ label: editor.roleName },
				]}
				title={editor.roleName}
				action={actions}
			/>
			{editor.isFixed ? (
				<p className="text-base text-muted-foreground">
					固定のロールは、変更も削除もできません。
				</p>
			) : null}
			{editor.saveErrorMessage === null ? null : (
				<p role="alert" className="text-sm text-danger">
					{editor.saveErrorMessage}
				</p>
			)}
			<Card title="名前">
				<TextField
					id="role-detail-name"
					label="名前"
					value={editor.name}
					onChange={editor.onChangeName}
					readOnly={!editor.canEdit}
					required={editor.canEdit}
					error={editor.nameError}
				/>
			</Card>
			<p className="text-base text-foreground">
				人数 <span className="font-bold">{editor.memberCount} 人</span>
			</p>
			<section className="flex flex-col gap-3">
				<h2 className="text-xl font-bold text-foreground">権限</h2>
				<PermissionTable editor={editor} />
			</section>
			{showsOrganizationPicker(editor.canEdit, editor.drafts) ? (
				<RoleOrganizationScopePicker
					organizations={editor.organizations}
					selectedOrganizationIds={editor.selectedOrganizationIds}
					errorMessage={editor.organizationErrorMessage}
					onToggleOrganization={editor.onToggleOrganization}
				/>
			) : null}
			<Dialog
				isOpen={editor.isConfirmingDelete}
				title="ロールを削除しますか"
				onClose={editor.onCancelDelete}
				footer={
					<>
						<Button variant="secondary" onClick={editor.onCancelDelete}>
							戻る
						</Button>
						<Button
							variant="secondary"
							className="border-danger text-danger hover:bg-danger"
							onClick={editor.onConfirmDelete}
							disabled={editor.isDeleting}
						>
							{editor.isDeleting ? "削除中" : "削除する"}
						</Button>
					</>
				}
			>
				<p className="text-base text-foreground">
					{editor.roleName} を削除すると、元に戻せません。
				</p>
				{editor.deleteErrorMessage === null ? null : (
					<p role="alert" className="text-sm text-danger">
						{editor.deleteErrorMessage}
					</p>
				)}
			</Dialog>
		</div>
	);
}

export function RoleDetailView({
	listHref,
	state,
	onRetry,
}: RoleDetailViewProps) {
	if (state.status === "loading") {
		return <LoadingState />;
	}
	if (state.status === "failed") {
		return (
			<div className="flex flex-col gap-6">
				<PageHeader
					breadcrumbs={[{ label: "ロールと権限", href: listHref }]}
					title="ロール"
				/>
				<ErrorState message={state.message} onRetry={onRetry} />
			</div>
		);
	}
	return <RoleEditor editor={state.data} />;
}
