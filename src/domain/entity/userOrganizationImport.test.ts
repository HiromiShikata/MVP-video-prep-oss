import { describe, expect, it } from "vitest";
import {
	validateOrganizationImportCsv,
	validateUserImportCsv,
	userImportHeader,
} from "./userOrganizationImport";

const userHeader = "email,name,organizationName";
const existing = ["Team A"];

describe("validateOrganizationImportCsv", () => {
	it("accepts valid rows and reports each invalid row with its line number", () => {
		const cases = [
			{
				name: "valid rows",
				text: "name\nTeam A\nTeam B\n",
				expectedErrors: [],
			},
			{
				name: "blank name",
				text: "name\nTeam A\n  \n",
				expectedErrors: [{ rowNumber: 3, reason: "name_empty" }],
			},
			{
				name: "duplicated name",
				text: "name\nTeam A\nTeam A\n",
				expectedErrors: [{ rowNumber: 3, reason: "name_duplicated" }],
			},
			{
				name: "wrong header",
				text: "title\nTeam A\n",
				expectedErrors: [{ rowNumber: 1, reason: "header_mismatch" }],
			},
			{
				name: "extra column",
				text: "name\nTeam A,extra\n",
				expectedErrors: [{ rowNumber: 2, reason: "column_count_mismatch" }],
			},
		];
		const results = cases.map((c) => {
			const result = validateOrganizationImportCsv(c.text);
			return { name: c.name, errors: result.ok ? [] : result.error.rowErrors };
		});
		expect(results).toEqual(
			cases.map((c) => ({ name: c.name, errors: c.expectedErrors })),
		);
	});
});

describe("validateUserImportCsv", () => {
	it("defines the users CSV columns without display language", () => {
		expect(userImportHeader).toEqual(["email", "name", "organizationName"]);
	});

	it("accepts valid rows and reports each invalid row with its line number", () => {
		const cases = [
			{
				name: "valid rows",
				text: `${userHeader}\nuser-1@example.com,User 1,Team A\n`,
				expectedErrors: [],
			},
			{
				name: "invalid email",
				text: `${userHeader}\nnot-an-email,User 1,Team A\n`,
				expectedErrors: [{ rowNumber: 2, reason: "email_invalid" }],
			},
			{
				name: "duplicated email ignoring case",
				text: `${userHeader}\nuser-1@example.com,User 1,Team A\nUSER-1@example.com,User 2,Team A\n`,
				expectedErrors: [{ rowNumber: 3, reason: "email_duplicated" }],
			},
			{
				name: "removed display language column",
				text: "email,name,displayLanguage,organizationName\nuser-1@example.com,User 1,ja,Team A\n",
				expectedErrors: [{ rowNumber: 1, reason: "header_mismatch" }],
			},
			{
				name: "organization not found",
				text: `${userHeader}\nuser-1@example.com,User 1,Team Z\n`,
				expectedErrors: [{ rowNumber: 2, reason: "organization_not_found" }],
			},
			{
				name: "name longer than the limit",
				text: `${userHeader}\nuser-1@example.com,${"n".repeat(101)},Team A\n`,
				expectedErrors: [{ rowNumber: 2, reason: "name_too_long" }],
			},
			{
				name: "several invalid rows keep every line number",
				text: `${userHeader}\nbad,User 1,Team A\nuser-2@example.com,User 2,Team A\n`,
				expectedErrors: [{ rowNumber: 2, reason: "email_invalid" }],
			},
		];
		const results = cases.map((c) => {
			const result = validateUserImportCsv(c.text, existing);
			return { name: c.name, errors: result.ok ? [] : result.error.rowErrors };
		});
		expect(results).toEqual(
			cases.map((c) => ({ name: c.name, errors: c.expectedErrors })),
		);
	});

	it("returns the valid rows when every row is valid", () => {
		const result = validateUserImportCsv(
			`${userHeader}\nuser-1@example.com,User 1,Team A\n`,
			existing,
		);
		expect(result).toEqual({
			ok: true,
			value: [
				{
					rowNumber: 2,
					email: "user-1@example.com",
					name: "User 1",
					organizationName: "Team A",
				},
			],
		});
	});
});
