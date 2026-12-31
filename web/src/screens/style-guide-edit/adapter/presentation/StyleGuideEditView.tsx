import { Check } from "lucide-react";
import type { ResourceState } from "../../../../api/resourceState";
import { Button } from "../../../../components/ui/Button";
import {
	PageHeader,
	type Breadcrumb,
} from "../../../../components/ui/PageHeader";
import { SelectField } from "../../../../components/ui/SelectField";
import { TextField } from "../../../../components/ui/TextField";
import { ErrorState, LoadingState } from "../../../../components/ui/StateViews";
import type {
	StyleRuleStatus,
	SubtitlePosition,
} from "../../../../../../src/domain/entity/styleGuideRule";
import type {
	StyleRuleForm,
	StyleRuleFormErrors,
} from "../../domain/styleRuleForm";

export type StyleGuideEditViewProps = {
	title: string;
	breadcrumbs: ReadonlyArray<Breadcrumb>;
	/** null until the saved rules have loaded. */
	form: StyleRuleForm | null;
	loadState: ResourceState<unknown>;
	errors: StyleRuleFormErrors;
	isSaving: boolean;
	saveFailureMessage: string | null;
	onRetry: () => void;
	onChange: (form: StyleRuleForm) => void;
	onSave: () => void;
};

const positionOptions: ReadonlyArray<{
	value: SubtitlePosition | "";
	label: string;
}> = [
	{ value: "", label: "選択" },
	{ value: "top", label: "上" },
	{ value: "middle", label: "中" },
	{ value: "bottom", label: "下" },
];

const statusOptions: ReadonlyArray<{ value: StyleRuleStatus; label: string }> =
	[
		{ value: "draft", label: "未確定" },
		{ value: "confirmed", label: "確定" },
	];

const FieldError = ({ id, message }: { id: string; message: string | null }) =>
	message === null ? null : (
		<p id={id} className="text-sm text-danger">
			{message}
		</p>
	);

export function StyleGuideEditView({
	title,
	breadcrumbs,
	form,
	loadState,
	errors,
	isSaving,
	saveFailureMessage,
	onRetry,
	onChange,
	onSave,
}: StyleGuideEditViewProps) {
	return (
		<div className="flex flex-col gap-6 p-6">
			<PageHeader
				breadcrumbs={breadcrumbs}
				title={title}
				action={
					<Button disabled={isSaving || form === null} onClick={onSave}>
						<Check aria-hidden="true" size={18} />
						保存
					</Button>
				}
			/>
			{loadState.status === "failed" ? (
				<ErrorState message={loadState.message} onRetry={onRetry} />
			) : null}
			{loadState.status === "loading" ? <LoadingState /> : null}
			{form === null ? null : (
				<section className="flex flex-col gap-4 rounded-lg border border-border bg-background p-6">
					<h2 className="text-xl font-bold text-foreground">項目</h2>
					<div className="grid grid-cols-1 gap-6 md:grid-cols-2">
						<div className="flex flex-col gap-1">
							<TextField
								id="style-rule-duration"
								label="尺の上限"
								value={form.duration}
								onChange={(duration) => onChange({ ...form, duration })}
								required
								disabled={isSaving}
								error={errors.duration}
							/>
							<p className="text-sm text-muted-foreground">
								切り抜きの長さが、この上限以下なら「合う」、超えたら「直す」になります。
							</p>
						</div>
						<div className="flex flex-col gap-1">
							<SelectField
								id="style-rule-position"
								label="テロップの位置"
								value={form.subtitlePosition}
								options={positionOptions}
								onChange={(value) =>
									onChange({
										...form,
										subtitlePosition: value as SubtitlePosition | "",
									})
								}
								disabled={isSaving}
							/>
							<FieldError
								id="style-rule-position-error"
								message={errors.subtitlePosition}
							/>
						</div>
						<TextField
							id="style-rule-chars"
							label="字幕の文字数（文字 / 行）"
							value={form.charsPerLine}
							onChange={(charsPerLine) => onChange({ ...form, charsPerLine })}
							required
							disabled={isSaving}
							error={errors.charsPerLine}
						/>
						<SelectField
							id="style-rule-status"
							label="状態"
							value={form.status}
							options={statusOptions}
							onChange={(value) =>
								onChange({ ...form, status: value as StyleRuleStatus })
							}
							disabled={isSaving}
						/>
					</div>
				</section>
			)}
			{saveFailureMessage === null ? null : (
				<p role="alert" className="text-sm text-danger">
					{saveFailureMessage}
				</p>
			)}
		</div>
	);
}
