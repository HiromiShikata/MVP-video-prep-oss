import { useId } from "react";
import { CheckCircle2, CircleAlert, Upload } from "lucide-react";
import { Button } from "../../../../components/ui/Button";
import { Card } from "../../../../components/ui/Card";
import {
	DataTable,
	type DataTableColumn,
} from "../../../../components/ui/DataTable";
import { PageHeader } from "../../../../components/ui/PageHeader";
import { StatusBadge } from "../../../../components/ui/StatusBadge";
import { EmptyState } from "../../../../components/ui/StateViews";
import type {
	CsvColumnStatus,
	CsvImportKind,
	CsvImportResult,
	ImportRowFailure,
} from "../../domain/csvImport";
import {
	canRegisterCsvImport,
	csvImportParentLabelOf,
	csvImportTitleOf,
	importRowReasonText,
} from "../../domain/csvImport";
import {
	canShowInvitationLinks,
	type ImportedInvitation,
} from "../../domain/invitationLink";

export type CsvImportRoleOption = { id: string; name: string };

export type CsvImportViewProps = {
	kind: CsvImportKind;
	parentHref: string;
	templateHref: string;
	fileName: string | null;
	columnStatuses: ReadonlyArray<CsvColumnStatus>;
	result: CsvImportResult;
	canImport: boolean;
	isBusy: boolean;
	/** The roles a user import can give its users; null for an organization import. */
	roleOptions: ReadonlyArray<CsvImportRoleOption> | null;
	roleId: string | null;
	onSelectFile: (file: File) => void;
	onSelectRole: (roleId: string) => void;
	onCheck: () => void;
	onRegister: () => void;
	onCopyInvitationLink?: (acceptUrl: string) => void;
};

const columnStatusColumns: ReadonlyArray<DataTableColumn<CsvColumnStatus>> = [
	{
		key: "field",
		header: "取り込む項目",
		render: (status) => (
			<span className="flex items-center gap-2">
				{status.field.label}
				<span className="text-sm text-muted-foreground">
					{status.field.required ? "必須" : "任意"}
				</span>
			</span>
		),
	},
	{
		key: "status",
		header: "状態",
		render: (status) => <StatusBadge tone={status.tone} label={status.label} />,
	},
];

const failureColumns: ReadonlyArray<DataTableColumn<ImportRowFailure>> = [
	{
		key: "row",
		header: "行番号",
		render: (row) => `${row.rowNumber} 行目`,
	},
	{
		key: "reason",
		header: "理由",
		render: (row) => importRowReasonText(row.reason),
	},
];

function InvitationLinks({
	invitations,
	onCopy,
}: {
	invitations: ReadonlyArray<ImportedInvitation>;
	onCopy: (acceptUrl: string) => void;
}) {
	return (
		<section className="flex flex-col gap-3">
			<h3 className="text-lg font-bold text-foreground">招待リンク</h3>
			<p className="text-sm text-danger">
				招待リンクは今だけ表示されます。閉じると、もう一度表示できません。
			</p>
			<ul className="flex flex-col gap-3">
				{invitations.map((invitation) => (
					<li
						key={invitation.id}
						className="flex flex-col gap-2 rounded-lg border border-border p-4"
					>
						<span className="text-base font-bold text-foreground">
							{invitation.email}
						</span>
						<span className="break-all text-base text-foreground">
							{invitation.acceptUrl}
						</span>
						<div>
							<Button
								variant="secondary"
								aria-label={`${invitation.email} の招待リンクをコピー`}
								onClick={() => onCopy(invitation.acceptUrl)}
							>
								コピー
							</Button>
						</div>
					</li>
				))}
			</ul>
		</section>
	);
}

function ResultSection({
	result,
	onCopyInvitationLink,
}: {
	result: CsvImportResult;
	onCopyInvitationLink: (acceptUrl: string) => void;
}) {
	if (result.status === "none") {
		return (
			<EmptyState
				title="検証結果がありません"
				description="CSV を選んで「検証」を押すと、ここに結果が出ます。"
			/>
		);
	}
	if (result.status === "invalid") {
		return (
			<div className="flex flex-col gap-4">
				<p
					role="alert"
					className="flex items-center gap-2 text-base font-bold text-danger"
				>
					<CircleAlert aria-hidden="true" size={20} />
					{result.rows.length} 行に誤りがあります。1 行も登録していません。
				</p>
				<DataTable
					caption="誤りのある行"
					columns={failureColumns}
					rows={result.rows}
					getRowKey={(row) => `${row.rowNumber}-${row.reason}`}
					emptyState={null}
				/>
			</div>
		);
	}
	if (result.status === "failed") {
		return (
			<p
				role="alert"
				className="flex items-center gap-2 text-base font-bold text-danger"
			>
				<CircleAlert aria-hidden="true" size={20} />
				{result.message}
			</p>
		);
	}
	const message =
		result.status === "valid"
			? `${result.rowCount} 行を検証しました。「取り込む」を押すと登録されます。`
			: `${result.rowCount} 行を登録しました。`;
	return (
		<div className="flex flex-col gap-4">
			<p
				role="status"
				className="flex items-center gap-2 text-base font-bold text-success"
			>
				<CheckCircle2 aria-hidden="true" size={20} />
				{message}
			</p>
			{result.status === "registered" && canShowInvitationLinks(result) ? (
				<InvitationLinks
					invitations={result.invitations ?? []}
					onCopy={onCopyInvitationLink}
				/>
			) : null}
		</div>
	);
}

export function CsvImportView({
	kind,
	parentHref,
	templateHref,
	fileName,
	columnStatuses,
	result,
	canImport,
	isBusy,
	roleOptions,
	roleId,
	onSelectFile,
	onSelectRole,
	onCheck,
	onRegister,
	onCopyInvitationLink = () => {},
}: CsvImportViewProps) {
	const roleSelectId = useId();
	const title = csvImportTitleOf(kind);
	return (
		<div className="flex flex-col gap-6">
			<PageHeader
				breadcrumbs={[
					{ label: csvImportParentLabelOf(kind), href: parentHref },
					{ label: "取り込み" },
				]}
				title={title}
				action={
					<div className="grid grid-cols-[max-content_max-content] gap-2 md:flex md:flex-wrap">
						<a
							href={templateHref}
							download={`${kind}-import.csv`}
							className="inline-flex min-h-10 items-center gap-2 whitespace-nowrap rounded-md border border-border bg-background px-4 text-base font-bold text-foreground hover:bg-muted"
						>
							ひな形をダウンロード
						</a>
						<Button
							variant="secondary"
							onClick={onCheck}
							disabled={
								fileName === null ||
								isBusy ||
								(roleOptions !== null && roleId === null)
							}
						>
							検証
						</Button>
						{canImport ? (
							<Button
								className="col-span-2 order-first md:order-none md:col-span-1"
								onClick={onRegister}
								disabled={!canRegisterCsvImport(result) || isBusy}
							>
								取り込む
							</Button>
						) : null}
					</div>
				}
			/>
			<Card title="CSV">
				{roleOptions === null ? null : (
					<div className="flex flex-col gap-2">
						<label
							htmlFor={roleSelectId}
							className="text-base font-bold text-foreground"
						>
							ロール
						</label>
						<select
							id={roleSelectId}
							className="min-h-10 rounded-md border border-border bg-background px-3 font-normal"
							value={roleId ?? ""}
							onChange={(event) => onSelectRole(event.target.value)}
						>
							<option value="">選んでください</option>
							{roleOptions.map((option) => (
								<option key={option.id} value={option.id}>
									{option.name}
								</option>
							))}
						</select>
					</div>
				)}
				<div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border p-8">
					<Upload
						aria-hidden="true"
						size={24}
						className="text-muted-foreground"
					/>
					<label className="inline-flex min-h-10 cursor-pointer items-center rounded-md border border-border bg-background px-4 text-base font-bold text-foreground focus-within:outline focus-within:outline-2 focus-within:outline-primary hover:bg-muted">
						ファイルを選ぶ
						<input
							type="file"
							accept=".csv,text/csv"
							className="sr-only"
							onChange={(event) => {
								const file = event.target.files?.[0];
								if (file !== undefined) {
									onSelectFile(file);
								}
							}}
						/>
					</label>
					<span className="text-sm text-muted-foreground">CSV</span>
				</div>
				<p className="rounded-md bg-muted px-3 py-2 text-base text-foreground">
					{fileName ?? "未選択"}
				</p>
			</Card>
			<section className="flex flex-col gap-3">
				<h2 className="text-xl font-bold text-foreground">列の対応</h2>
				<DataTable
					caption="列の対応"
					columns={columnStatusColumns}
					rows={columnStatuses}
					getRowKey={(status) => status.field.column}
					emptyState={null}
				/>
			</section>
			<section className="flex flex-col gap-3">
				<h2 className="text-xl font-bold text-foreground">検証結果</h2>
				<ResultSection
					result={result}
					onCopyInvitationLink={onCopyInvitationLink}
				/>
			</section>
		</div>
	);
}
