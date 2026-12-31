import type { ResourceState } from "../../../../api/resourceState";
import { Button } from "../../../../components/ui/Button";
import { PageHeader } from "../../../../components/ui/PageHeader";
import { ErrorState, LoadingState } from "../../../../components/ui/StateViews";
import { StatusBadge } from "../../../../components/ui/StatusBadge";
import { TextField } from "../../../../components/ui/TextField";
import {
	LEARNING_USE_LABEL,
	type TenantSettingsErrors,
	type TenantSettingsInput,
} from "../../domain/tenantSettingsInput";

export type TenantSettingsEditorView = {
	input: TenantSettingsInput;
	errors: TenantSettingsErrors;
	canEdit: boolean;
	isSaving: boolean;
	saveErrorMessage: string | null;
	savedMessage: string | null;
	onChangeName: (value: string) => void;
	onChangeRetention: (value: string) => void;
	onSave: () => void;
};

export type TenantSettingsViewProps = {
	state: ResourceState<TenantSettingsEditorView>;
	onRetry: () => void;
};

function SettingsEditor({ editor }: { editor: TenantSettingsEditorView }) {
	return (
		<div className="flex flex-col gap-6">
			<PageHeader
				breadcrumbs={[{ label: "テナント設定" }]}
				title="テナント設定"
				action={
					editor.canEdit ? (
						<Button onClick={editor.onSave} disabled={editor.isSaving}>
							{editor.isSaving ? "保存中" : "保存"}
						</Button>
					) : undefined
				}
			/>
			{editor.saveErrorMessage === null ? null : (
				<p role="alert" className="text-sm text-danger">
					{editor.saveErrorMessage}
				</p>
			)}
			{editor.savedMessage === null ? null : (
				<p role="status" className="text-sm font-bold text-success">
					{editor.savedMessage}
				</p>
			)}
			<section className="grid gap-4 rounded-lg border border-border bg-background p-6 md:grid-cols-2">
				<TextField
					id="tenant-settings-name"
					label="テナント名"
					value={editor.input.name}
					onChange={editor.onChangeName}
					readOnly={!editor.canEdit}
					required={editor.canEdit}
					error={editor.errors.name}
				/>
				<TextField
					id="tenant-settings-retention"
					label="素材の保存期間（日）"
					value={editor.input.sourceMediaRetentionDays}
					onChange={editor.onChangeRetention}
					readOnly={!editor.canEdit}
					required={editor.canEdit}
					error={editor.errors.sourceMediaRetentionDays}
				/>
				<div className="flex flex-col gap-1">
					<span className="text-sm font-bold text-foreground">
						学習への利用
					</span>
					<div>
						<StatusBadge tone="neutral" label={LEARNING_USE_LABEL} />
					</div>
				</div>
			</section>
		</div>
	);
}

export function TenantSettingsView({
	state,
	onRetry,
}: TenantSettingsViewProps) {
	if (state.status === "loading") {
		return <LoadingState />;
	}
	if (state.status === "failed") {
		return (
			<div className="flex flex-col gap-6">
				<PageHeader
					breadcrumbs={[{ label: "テナント設定" }]}
					title="テナント設定"
				/>
				<ErrorState message={state.message} onRetry={onRetry} />
			</div>
		);
	}
	return <SettingsEditor editor={state.data} />;
}
