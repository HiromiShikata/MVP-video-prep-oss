import { type DomainResult, fail, succeed } from "../result";
import { parseCsv } from "../csv";
import type { Timestamp } from "./timestamp";

export type UserOrganizationImport = {
	id: string;
	tenantId: string;
	fileKey: string;
	status: "registered" | "rejected";
	importedAt: Timestamp;
};

export type ImportRowError = {
	rowNumber: number;
	reason:
		| "column_count_mismatch"
		| "header_mismatch"
		| "name_empty"
		| "name_too_long"
		| "name_duplicated"
		| "email_invalid"
		| "email_duplicated"
		| "organization_not_found";
};

export type OrganizationImportRow = { rowNumber: number; name: string };

export type UserImportRow = {
	rowNumber: number;
	email: string;
	name: string;
	organizationName: string;
};

export type ImportValidationError = { rowErrors: readonly ImportRowError[] };

export const organizationImportHeader = ["name"] as const;
export const userImportHeader = ["email", "name", "organizationName"] as const;

const maxNameLength = 100;
const emailPattern = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;
const legacyUserImportHeader = [
	"email",
	"name",
	"displayLanguage",
	"organizationName",
] as const;

const sameHeader = (
	cells: readonly string[],
	header: readonly string[],
): boolean =>
	cells.length === header.length &&
	cells.every((cell, index) => cell.trim() === header[index]);

const validateName = (name: string): ImportRowError["reason"] | null => {
	if (name.trim() === "") {
		return "name_empty";
	}
	return name.length > maxNameLength ? "name_too_long" : null;
};

const finish = <T>(
	rows: T[],
	errors: ImportRowError[],
): DomainResult<readonly T[], ImportValidationError> =>
	errors.length > 0 ? fail({ rowErrors: errors }) : succeed(rows);

export const validateOrganizationImportCsv = (
	text: string,
): DomainResult<readonly OrganizationImportRow[], ImportValidationError> => {
	const records = parseCsv(text);
	const [headerRecord, ...body] = records;
	if (
		headerRecord === undefined ||
		!sameHeader(headerRecord.cells, organizationImportHeader)
	) {
		return fail({
			rowErrors: [
				{
					rowNumber: headerRecord?.rowNumber ?? 1,
					reason: "header_mismatch",
				},
			],
		});
	}
	const rows: OrganizationImportRow[] = [];
	const errors: ImportRowError[] = [];
	const names = new Set<string>();
	for (const record of body) {
		if (record.cells.length !== organizationImportHeader.length) {
			errors.push({
				rowNumber: record.rowNumber,
				reason: "column_count_mismatch",
			});
			continue;
		}
		const [rawName = ""] = record.cells;
		const name = rawName.trim();
		const nameError = validateName(name);
		if (nameError !== null) {
			errors.push({ rowNumber: record.rowNumber, reason: nameError });
			continue;
		}
		if (names.has(name)) {
			errors.push({ rowNumber: record.rowNumber, reason: "name_duplicated" });
			continue;
		}
		names.add(name);
		rows.push({ rowNumber: record.rowNumber, name });
	}
	return finish(rows, errors);
};

export const validateUserImportCsv = (
	text: string,
	existingOrganizationNames: readonly string[],
): DomainResult<readonly UserImportRow[], ImportValidationError> => {
	const records = parseCsv(text);
	const [headerRecord, ...body] = records;
	const legacyHeader =
		headerRecord !== undefined &&
		sameHeader(headerRecord.cells, legacyUserImportHeader);
	if (
		headerRecord === undefined ||
		(!sameHeader(headerRecord.cells, userImportHeader) && !legacyHeader)
	) {
		return fail({
			rowErrors: [
				{
					rowNumber: headerRecord?.rowNumber ?? 1,
					reason: "header_mismatch",
				},
			],
		});
	}
	const rows: UserImportRow[] = [];
	const errors: ImportRowError[] = [];
	const emails = new Set<string>();
	for (const record of body) {
		if (record.cells.length !== (legacyHeader ? 4 : userImportHeader.length)) {
			errors.push({
				rowNumber: record.rowNumber,
				reason: "column_count_mismatch",
			});
			continue;
		}
		const [rawEmail = "", rawName = "", rawOrganization = ""] = legacyHeader
			? [record.cells[0], record.cells[1], record.cells[3]].map((cell) =>
					(cell ?? "").trim(),
				)
			: record.cells.map((cell) => cell.trim());
		const email = rawEmail.toLowerCase();
		const nameError = validateName(rawName);
		if (!emailPattern.test(email)) {
			errors.push({ rowNumber: record.rowNumber, reason: "email_invalid" });
			continue;
		}
		if (emails.has(email)) {
			errors.push({
				rowNumber: record.rowNumber,
				reason: "email_duplicated",
			});
			continue;
		}
		if (nameError !== null) {
			errors.push({ rowNumber: record.rowNumber, reason: nameError });
			continue;
		}
		if (!existingOrganizationNames.includes(rawOrganization)) {
			errors.push({
				rowNumber: record.rowNumber,
				reason: "organization_not_found",
			});
			continue;
		}
		emails.add(email);
		rows.push({
			rowNumber: record.rowNumber,
			email,
			name: rawName,
			organizationName: rawOrganization,
		});
	}
	return finish(rows, errors);
};
