import { describe, expect, it } from "vitest";
import {
	type CsvImportResult,
	canRegisterCsvImport,
	csvColumnStatusesOf,
	csvImportFieldsOf,
	csvTemplateHrefOf,
	importRowReasonText,
} from "./csvImport";

describe("csvTemplateHrefOf", () => {
	it.each([
		{
			kind: "users" as const,
			header: "email,name,displayLanguage,organizationName",
		},
		{ kind: "organizations" as const, header: "name" },
	])("$kind template holds the fixed header row", ({ kind, header }) => {
		const href = csvTemplateHrefOf(kind);
		expect(decodeURIComponent(href.split(",").slice(1).join(","))).toBe(
			`${header}\n`,
		);
	});
});

describe("csvColumnStatusesOf", () => {
	it("leaves every column undecided before a file is chosen", () => {
		const statuses = csvColumnStatusesOf("organizations", null);
		expect(statuses.map((status) => status.label)).toEqual(["未確定"]);
	});

	it.each([
		{
			name: "a header with every required column matches",
			csv: "email,name,displayLanguage\nx@example.com,Example,ja\n",
			expected: ["合う", "合う", "合う", "直す"],
		},
		{
			name: "a header missing a column marks that column as to fix",
			csv: "email,displayLanguage\n",
			expected: ["合う", "直す", "合う", "直す"],
		},
	])("$name", ({ csv, expected }) => {
		const statuses = csvColumnStatusesOf("users", csv);
		expect(statuses.map((status) => status.label)).toEqual(expected);
	});

	it("reads the users columns in the domain order", () => {
		expect(csvImportFieldsOf("users").map((field) => field.column)).toEqual([
			"email",
			"name",
			"displayLanguage",
			"organizationName",
		]);
	});
});

describe("importRowReasonText", () => {
	it.each([
		{
			reason: "email_invalid",
			expected: "メールアドレスの形式が正しくありません",
		},
		{ reason: "unknown_reason", expected: "unknown_reason" },
	])("$reason is shown as $expected", ({ reason, expected }) => {
		expect(importRowReasonText(reason)).toBe(expected);
	});
});

describe("canRegisterCsvImport", () => {
	it.each<{ name: string; result: CsvImportResult; expected: boolean }>([
		{ name: "no check yet", result: { status: "none" }, expected: false },
		{
			name: "a valid check",
			result: { status: "valid", rowCount: 2 },
			expected: true,
		},
		{
			name: "a check with faulty rows",
			result: {
				status: "invalid",
				rows: [{ rowNumber: 2, reason: "name_empty" }],
			},
			expected: false,
		},
	])("$name allows registering: $expected", ({ result, expected }) => {
		expect(canRegisterCsvImport(result)).toBe(expected);
	});
});
