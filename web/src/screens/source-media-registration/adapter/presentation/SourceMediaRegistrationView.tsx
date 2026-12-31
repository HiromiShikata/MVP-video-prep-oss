import { Upload } from "lucide-react";
import { Button } from "../../../../components/ui/Button";
import {
	PageHeader,
	type Breadcrumb,
} from "../../../../components/ui/PageHeader";
import { TextField } from "../../../../components/ui/TextField";
import { formatTimecode } from "../../../../format/timecode";
import { videoFileInputAccept } from "../../../../format/videoFile";
import type {
	SourceMediaRegistrationErrors,
	SourceMediaRegistrationForm,
} from "../../domain/sourceMediaRegistrationForm";
import { uploadProgressPercent } from "../../domain/uploadParts";

export type SourceMediaUploadProgress = {
	completedParts: number;
	totalParts: number;
};

export type SourceMediaRegistrationViewProps = {
	breadcrumbs: ReadonlyArray<Breadcrumb>;
	form: SourceMediaRegistrationForm;
	errors: SourceMediaRegistrationErrors;
	/** The length read from the chosen file, or null before it is read. */
	durationSeconds: number | null;
	isSending: boolean;
	progress: SourceMediaUploadProgress | null;
	failureMessage: string | null;
	onChangeName: (name: string) => void;
	onSelectFile: (file: File | null) => void;
	onChangeRightsConfirmed: (rightsConfirmed: boolean) => void;
	onSubmit: () => void;
	onCancel: () => void;
};

const ProgressBar = ({
	percent,
	label,
}: {
	percent: number;
	label: string;
}) => (
	<div className="flex flex-col gap-2">
		<div
			role="progressbar"
			aria-label={label}
			aria-valuemin={0}
			aria-valuemax={100}
			aria-valuenow={percent}
			className="h-2 w-full overflow-hidden rounded-md bg-muted"
		>
			<div className="h-full bg-primary" style={{ width: `${percent}%` }} />
		</div>
		<p className="text-sm text-muted-foreground">{label}</p>
	</div>
);

export function SourceMediaRegistrationView({
	breadcrumbs,
	form,
	errors,
	durationSeconds,
	isSending,
	progress,
	failureMessage,
	onChangeName,
	onSelectFile,
	onChangeRightsConfirmed,
	onSubmit,
	onCancel,
}: SourceMediaRegistrationViewProps) {
	const percent =
		progress === null
			? 0
			: uploadProgressPercent(progress.completedParts, progress.totalParts);
	return (
		<div className="flex flex-col gap-6 p-6">
			<PageHeader
				breadcrumbs={breadcrumbs}
				title="素材の登録"
				action={
					isSending ? (
						<Button variant="secondary" onClick={onCancel}>
							送信を取りやめる
						</Button>
					) : (
						<Button disabled={!form.rightsConfirmed} onClick={onSubmit}>
							<Upload aria-hidden="true" size={18} />
							登録
						</Button>
					)
				}
			/>
			<section className="flex flex-col gap-4 rounded-lg border border-border bg-background p-6">
				<h2 className="text-xl font-bold text-foreground">素材の情報</h2>
				<TextField
					id="source-media-name"
					label="名前"
					value={form.name}
					onChange={onChangeName}
					required
					disabled={isSending}
					error={errors.name}
				/>
				<div className="flex flex-col gap-1">
					<span className="text-sm font-bold text-foreground">ファイル</span>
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
								disabled={isSending}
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
					{durationSeconds === null ? null : (
						<p className="text-sm text-muted-foreground">
							尺 {formatTimecode(durationSeconds)}（ファイルから読み取りました）
						</p>
					)}
					{errors.file === null ? null : (
						<p className="text-sm text-danger">{errors.file}</p>
					)}
				</div>
				<div className="flex flex-col gap-1">
					<label className="flex items-start gap-2 text-base text-foreground">
						<input
							type="checkbox"
							name="rightsConfirmed"
							checked={form.rightsConfirmed}
							disabled={isSending}
							onChange={(event) =>
								onChangeRightsConfirmed(event.target.checked)
							}
							className="mt-1 size-4"
						/>
						<span>素材の利用の許諾（出演者と権利者）</span>
					</label>
					{errors.rightsConfirmed === null ? null : (
						<p className="text-sm text-danger">{errors.rightsConfirmed}</p>
					)}
				</div>
			</section>
			{progress === null ? null : (
				<ProgressBar
					percent={percent}
					label={`送信中 ${progress.completedParts} / ${progress.totalParts} パート`}
				/>
			)}
			{failureMessage === null ? null : (
				<p role="alert" className="text-base text-danger">
					{failureMessage}
				</p>
			)}
		</div>
	);
}
