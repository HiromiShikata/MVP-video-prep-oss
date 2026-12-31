import { parseCsv } from "../../../../../src/domain/csv";
import { organizationImportHeader } from "../../../../../src/domain/entity/userOrganizationImport";
import type { StatusTone } from "../../../components/ui/StatusBadge";
import type { ImportedInvitation } from "./invitationLink";

export type CsvImportKind = "users" | "organizations";

export type CsvImportField = {
	column: string;
	label: string;
	required: boolean;
};

const userImportFields: ReadonlyArray<CsvImportField> = [
	{ column: "email", label: "メールアドレス", required: true },
	{ column: "name", label: "名前", required: true },
	{ column: "organizationName", label: "組織", required: false },
];

const organizationImportFields: ReadonlyArray<CsvImportField> = [
	{ column: "name", label: "名前", required: true },
];

export const csvImportFieldsOf = (
	kind: CsvImportKind,
): ReadonlyArray<CsvImportField> =>
	kind === "users" ? userImportFields : organizationImportFields;

export const csvImportTitleOf = (kind: CsvImportKind): string =>
	kind === "users" ? "ユーザーと組織の取り込み" : "組織の取り込み";

export const csvImportParentLabelOf = (kind: CsvImportKind): string =>
	kind === "users" ? "ユーザーと組織" : "組織";

/** A CSV file that holds only the header row, to fill in and import. */
export const csvTemplateHrefOf = (kind: CsvImportKind): string => {
	const header =
		kind === "users"
			? ["email", "name", "organizationName"]
			: organizationImportHeader;
	return `data:text/csv;charset=utf-8,${encodeURIComponent(`${header.join(",")}\n`)}`;
};

export type CsvColumnStatus = {
	field: CsvImportField;
	tone: StatusTone;
	label: string;
};

/**
 * Compares the header row of the chosen file with the fixed columns the import
 * reads. Before a file is chosen every column is undecided.
 */
export const csvColumnStatusesOf = (
	kind: CsvImportKind,
	csvText: string | null,
): ReadonlyArray<CsvColumnStatus> => {
	const header = csvText === null ? null : parseCsv(csvText)[0];
	const columns = header?.cells.map((cell) => cell.trim()) ?? null;
	return csvImportFieldsOf(kind).map((field) => {
		if (columns === null) {
			return { field, tone: "pending", label: "未確定" };
		}
		return columns.includes(field.column)
			? { field, tone: "success", label: "合う" }
			: { field, tone: "fix", label: "直す" };
	});
};

const importRowReasonLabels: Partial<Record<string, string>> = {
	column_count_mismatch: "列の数が違います",
	header_mismatch: "見出しの行が一致しません",
	name_empty: "名前が空です",
	name_too_long: "名前が長すぎます",
	name_duplicated: "名前が同じ行にあります",
	email_invalid: "メールアドレスの形式が正しくありません",
	email_duplicated: "メールアドレスが同じ行にあります",
	display_language_invalid: "表示言語は ja か en にしてください",
	organization_not_found: "組織が見つかりません",
};

/** The text shown for a reason code the server returns for a faulty row. */
export const importRowReasonText = (reason: string): string =>
	importRowReasonLabels[reason] ?? reason;

export type ImportRowFailure = {
	rowNumber: number;
	reason: string;
};

/** The outcome of the last check or import, shown in the result section. */
export type CsvImportResult =
	| { status: "none" }
	| { status: "invalid"; rows: ReadonlyArray<ImportRowFailure> }
	| { status: "valid"; rowCount: number }
	| {
			status: "registered";
			rowCount: number;
			invitations?: ReadonlyArray<ImportedInvitation>;
	  }
	| { status: "failed"; message: string };

export const canRegisterCsvImport = (result: CsvImportResult): boolean =>
	result.status === "valid";
