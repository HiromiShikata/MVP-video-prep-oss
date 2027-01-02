import { describe, expect, it } from "vitest";
import type { CsvImportResult } from "./csvImport";
import {
	canShowInvitationLinks,
	importedInvitationsOf,
	type ImportedInvitation,
} from "./invitationLink";

const invitation: ImportedInvitation = {
	id: "i1",
	email: "member@example.com",
	acceptUrl: "https://example.test/invitations/accept?token=t1",
};

describe("importedInvitationsOf", () => {
	it.each<{
		name: string;
		response: { invitations?: ReadonlyArray<ImportedInvitation> };
		expected: ReadonlyArray<ImportedInvitation>;
	}>([
		{
			name: "a registration answer keeps each registered user's invitation in order",
			response: { invitations: [invitation] },
			expected: [invitation],
		},
		{
			name: "a registration answer with no invitation yields none",
			response: { invitations: [] },
			expected: [],
		},
		{
			name: "an answer without the invitations field yields none",
			response: {},
			expected: [],
		},
	])("$name", ({ response, expected }) => {
		expect(importedInvitationsOf(response)).toEqual(expected);
	});
});

describe("canShowInvitationLinks", () => {
	it.each<{ name: string; result: CsvImportResult; expected: boolean }>([
		{
			name: "before a file is chosen no link is shown",
			result: { status: "none" },
			expected: false,
		},
		{
			name: "a check that registers nothing shows no link",
			result: { status: "valid", rowCount: 2 },
			expected: false,
		},
		{
			name: "a faulty file shows no link",
			result: {
				status: "invalid",
				rows: [{ rowNumber: 2, reason: "email_invalid" }],
			},
			expected: false,
		},
		{
			name: "a failed import shows no link",
			result: { status: "failed", message: "通信できませんでした。" },
			expected: false,
		},
		{
			name: "a registration with invitations shows each link once, right after the registration",
			result: { status: "registered", rowCount: 1, invitations: [invitation] },
			expected: true,
		},
		{
			name: "a registration with no invitation, such as an organization import, shows no link",
			result: { status: "registered", rowCount: 1, invitations: [] },
			expected: false,
		},
	])("$name", ({ result, expected }) => {
		expect(canShowInvitationLinks(result)).toBe(expected);
	});
});
