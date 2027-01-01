import { Upload } from "lucide-react";
import { Button } from "../../../../components/ui/Button";
import {
	PageHeader,
	type Breadcrumb,
} from "../../../../components/ui/PageHeader";
import { SelectField } from "../../../../components/ui/SelectField";
import { formatTimecode } from "../../../../format/timecode";
import { videoFileInputAccept } from "../../../../format/videoFile";
import type {
	ReferenceVideoForm,
	ReferenceVideoFormErrors,
} from "../../domain/referenceVideoForm";
import type { ProcessingFailureCode } from "../../../../../../src/domain/entity/processingState";
import { processingFailureReason } from "../../../../domain/processingFailure";

/** The draft of the style guide rules, which starts once the video is registered. */
export type ReferenceVideoDraftState =
	| { status: "idle" }
	| { status: "drafting" }
	| {
			status: "failed";
			message: string;
			reasonCode?: ProcessingFailureCode;
	  };

export type ReferenceVideoRegistrationViewProps = {
	breadcrumbs: ReadonlyArray<Breadcrumb>;
	form: ReferenceVideoForm;
	errors: ReferenceVideoFormErrors;
	isSaving: boolean;
	failureMessage: string | null;
	draft: ReferenceVideoDraftState;
	onSelectFile: (file: File | null) => void;
	onSubmit: () => void;
	onCancel: () => void;
	/** Starts the draft again for the video that is already registered. */
	onRetryDraft: () => void;
	onOpenStyleGuide: () => void;
	failureReasonCode?: ProcessingFailureCode;
	canRerun?: boolean;
	onRerun?: () => void;
};

const kindOptions = [{ value: "finished", label: "完成版" }];

/** The length read from the chosen file, shown instead of typed. */
const durationText = (
	form: ReferenceVideoForm,
	errors: ReferenceVideoFormErrors,
): string => {
	if (form.durationSeconds !== null) {
		return formatTimecode(form.durationSeconds);
	}
	if (form.file === null || errors.duration !== null) {
		return "—";
	}
	return "読み取り中";
};

export function ReferenceVideoRegistrationView({
	breadcrumbs,
	form,
	errors,
	isSaving,
	failureMessage,
	draft,
	onSelectFile,
	onSubmit,
	onCancel,
	onRetryDraft,
	onOpenStyleGuide,
	failureReasonCode,
	canRerun = true,
	onRerun = () => {},
}: ReferenceVideoRegistrationViewProps) {
	return (
		<div className="flex flex-col gap-6">
			<PageHeader
				breadcrumbs={breadcrumbs}
				title="参考動画の登録"
				action={
					isSaving ? (
						<Button variant="secondary" onClick={onCancel}>
							送信を取りやめる
						</Button>
					) : (
						<Button onClick={onSubmit}>
							<Upload aria-hidden="true" size={18} />
							登録
						</Button>
					)
				}
			/>
			<section className="flex flex-col gap-4 rounded-lg border border-border bg-background p-6">
				<h2 className="text-xl font-bold text-foreground">動画</h2>
				<div className="flex flex-col gap-1">
					<span className="text-sm font-bold text-foreground">
						動画のファイル
					</span>
					<div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border p-6">
						<Upload
							aria-hidden="true"
							size={24}
							className="text-muted-foreground"
						/>
						<label className="inline-flex min-h-10 cursor-pointer items-center rounded-md border border-border bg-background px-4 text-base font-bold text-foreground hover:bg-muted">
							ファイルを選ぶ
							<input
								type="file"
								name="file"
								accept={videoFileInputAccept}
								disabled={isSaving}
								className="sr-only"
								onChange={(event) =>
									onSelectFile(event.target.files?.item(0) ?? null)
								}
							/>
						</label>
						<span className="text-sm text-muted-foreground">MP4、MOV</span>
					</div>
					<p className="text-base text-foreground">
						{form.file === null ? "未選択" : form.file.name}
					</p>
					{errors.file === null ? null : (
						<p className="text-sm text-danger">{errors.file}</p>
					)}
				</div>
				<div className="grid grid-cols-1 gap-6 md:grid-cols-2">
					<SelectField
						id="reference-video-kind"
						label="種類"
						value={form.kind}
						options={kindOptions}
						onChange={() => {}}
						disabled={isSaving}
					/>
					<div className="flex flex-col gap-1">
						<span className="text-sm font-bold text-foreground">尺</span>
						<p className="text-base tabular-nums text-foreground">
							{durationText(form, errors)}
						</p>
						{errors.duration === null ? null : (
							<p className="text-sm text-danger">{errors.duration}</p>
						)}
					</div>
				</div>
			</section>
			{isSaving ? (
				<p role="status" className="text-base text-muted-foreground">
					送信しています。
				</p>
			) : null}
			{failureMessage === null ? null : (
				<div
					role="alert"
					className="flex items-center gap-3 text-base text-danger"
				>
					<span>
						{failureReasonCode
							? processingFailureReason({
									kind: "failed",
									reason: failureMessage,
									reasonCode: failureReasonCode,
								})
							: failureMessage}
					</span>
					{failureReasonCode && canRerun ? (
						<Button variant="secondary" onClick={onRerun}>
							再実行
						</Button>
					) : null}
				</div>
			)}
			{draft.status === "drafting" ? (
				<p role="status" className="text-base text-muted-foreground">
					案を作成しています。
				</p>
			) : null}
			{draft.status === "failed" ? (
				<section
					role="alert"
					className="flex flex-col gap-3 rounded-lg border border-border bg-background p-6"
				>
					<p className="text-base text-danger">
						{draft.reasonCode
							? processingFailureReason({
									kind: "failed",
									reason: draft.message,
									reasonCode: draft.reasonCode,
								})
							: draft.message}
					</p>
					<p className="text-base text-foreground">
						参考動画は登録されています。
					</p>
					<div className="flex flex-wrap gap-3">
						{canRerun ? (
							<Button onClick={onRetryDraft}>案を作り直す</Button>
						) : null}
						<Button variant="secondary" onClick={onOpenStyleGuide}>
							制作基準を開く
						</Button>
					</div>
				</section>
			) : null}
		</div>
	);
}
