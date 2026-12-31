import { type DomainResult, fail, succeed } from "../result";
import { parseCsv } from "../csv";
import type { DisplayLanguage } from "./user";
import type { Timestamp } from "./timestamp";

export type UserOrganizationImport = {
	id: string;
	tenantId: string;
	fileKey: string;
	status: "registered" | "rejected";
	importedAt: Timestamp;
};

export type ImportRowError = {
	lineNumber: number;
	reason:
		| "column_count_mismatch"
		| "header_mismatch"
		| "name_empty"
		| "name_too_long"
		| "name_duplicated"
		| "email_invalid"
		| "email_duplicated"
		| "display_language_invalid"
		| "organization_not_found";
};

export type OrganizationImportRow = { lineNumber: number; name: string };

export type UserImportRow = {
	lineNumber: number;
	email: string;
	name: string;
	displayLanguage: DisplayLanguage;
	organizationName: string;
};

export type ImportValidationError = { rowErrors: readonly ImportRowError[] };

export const organizationImportHeader = ["name"] as const;
export const userImportHeader = [
	"email",
	"name",
	"displayLanguage",
	"organizationName",
] as const;

const maxNameLength = 100;
const emailPattern = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;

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
					lineNumber: headerRecord?.lineNumber ?? 1,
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
				lineNumber: record.lineNumber,
				reason: "column_count_mismatch",
			});
			continue;
		}
		const [rawName = ""] = record.cells;
		const name = rawName.trim();
		const nameError = validateName(name);
		if (nameError !== null) {
			errors.push({ lineNumber: record.lineNumber, reason: nameError });
			continue;
		}
		if (names.has(name)) {
			errors.push({ lineNumber: record.lineNumber, reason: "name_duplicated" });
			continue;
		}
		names.add(name);
		rows.push({ lineNumber: record.lineNumber, name });
	}
	return finish(rows, errors);
};

export const validateUserImportCsv = (
	text: string,
	existingOrganizationNames: readonly string[],
): DomainResult<readonly UserImportRow[], ImportValidationError> => {
	const records = parseCsv(text);
	const [headerRecord, ...body] = records;
	if (
		headerRecord === undefined ||
		!sameHeader(headerRecord.cells, userImportHeader)
	) {
		return fail({
			rowErrors: [
				{
					lineNumber: headerRecord?.lineNumber ?? 1,
					reason: "header_mismatch",
				},
			],
		});
	}
	const rows: UserImportRow[] = [];
	const errors: ImportRowError[] = [];
	const emails = new Set<string>();
	for (const record of body) {
		if (record.cells.length !== userImportHeader.length) {
			errors.push({
				lineNumber: record.lineNumber,
				reason: "column_count_mismatch",
			});
			continue;
		}
		const [
			rawEmail = "",
			rawName = "",
			rawLanguage = "",
			rawOrganization = "",
		] = record.cells.map((cell) => cell.trim());
		const email = rawEmail.toLowerCase();
		const nameError = validateName(rawName);
		if (!emailPattern.test(email)) {
			errors.push({ lineNumber: record.lineNumber, reason: "email_invalid" });
			continue;
		}
		if (emails.has(email)) {
			errors.push({
				lineNumber: record.lineNumber,
				reason: "email_duplicated",
			});
			continue;
		}
		if (nameError !== null) {
			errors.push({ lineNumber: record.lineNumber, reason: nameError });
			continue;
		}
		if (rawLanguage !== "ja" && rawLanguage !== "en") {
			errors.push({
				lineNumber: record.lineNumber,
				reason: "display_language_invalid",
			});
			continue;
		}
		if (!existingOrganizationNames.includes(rawOrganization)) {
			errors.push({
				lineNumber: record.lineNumber,
				reason: "organization_not_found",
			});
			continue;
		}
		emails.add(email);
		rows.push({
			lineNumber: record.lineNumber,
			email,
			name: rawName,
			displayLanguage: rawLanguage,
			organizationName: rawOrganization,
		});
	}
	return finish(rows, errors);
};
