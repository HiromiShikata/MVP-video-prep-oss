import { describe, expect, it } from "vitest";
import type { SessionState } from "../../../session/session";
import {
	canEditOrganizationName,
	organizationNameBodyOf,
	organizationNameErrorOf,
	organizationSaveErrorMessageOf,
} from "./organizationForm";

const sessionWith = (
	grantedPermissions: SessionState["grantedPermissions"],
	accountKind: SessionState["user"]["accountKind"] = "member",
): SessionState => ({
	user: {
		id: "u1",
		name: "Example Member",
		email: "member@example.com",
		displayLanguage: "ja",
		accountKind,
	},
	tenant: { id: "t1", name: "Example Tenant" },
	grantedPermissions,
});

describe("organizationNameErrorOf", () => {
	it.each<{ name: string; input: string; expected: string | null }>([
		{
			name: "an empty name is refused with the message",
			input: "",
			expected: "組織の名前を入力してください。",
		},
		{
			name: "a blank name is refused with the same message",
			input: "   ",
			expected: "組織の名前を入力してください。",
		},
		{
			name: "a name with text is accepted",
			input: "Example Team",
			expected: null,
		},
	])("$name", ({ input, expected }) => {
		expect(organizationNameErrorOf(input)).toBe(expected);
	});
});

describe("organizationNameBodyOf", () => {
	it.each<{ name: string; input: string; expected: { name: string } }>([
		{
			name: "sends the name without the surrounding spaces",
			input: "  Example Team ",
			expected: { name: "Example Team" },
		},
		{
			name: "sends a name that has no surrounding spaces as it is",
			input: "Other Team",
			expected: { name: "Other Team" },
		},
	])("$name", ({ input, expected }) => {
		expect(organizationNameBodyOf(input)).toEqual(expected);
	});
});

describe("canEditOrganizationName", () => {
	it.each<{ name: string; session: SessionState; expected: boolean }>([
		{
			name: "a member with the import operation of the user and organization permission may create and rename",
			session: sessionWith([
				{ permissionCode: "user_invitation", operations: ["view", "import"] },
			]),
			expected: true,
		},
		{
			name: "a SuperAdmin may create and rename",
			session: sessionWith([], "superAdmin"),
			expected: true,
		},
		{
			name: "a member who may only view the organizations may not create or rename",
			session: sessionWith([
				{ permissionCode: "user_invitation", operations: ["view"] },
			]),
			expected: false,
		},
		{
			name: "a member who may only invite users may not create or rename",
			session: sessionWith([
				{ permissionCode: "user_invitation", operations: ["view", "invite"] },
			]),
			expected: false,
		},
	])("$name", ({ session, expected }) => {
		expect(canEditOrganizationName(session)).toBe(expected);
	});
});

describe("organizationSaveErrorMessageOf", () => {
	it.each<{ name: string; reason: string; expected: string }>([
		{
			name: "a name already used by another organization is named as duplicated",
			reason: "name_duplicated",
			expected: "同じ名前の組織があります。",
		},
		{
			name: "an empty name is refused with the name message",
			reason: "name_empty",
			expected: "組織の名前を入力してください。",
		},
		{
			name: "any other failure shows the general message",
			reason: "organization_target_not_found",
			expected:
				"保存できませんでした。入力内容を確認して再度お試しください。",
		},
	])("$name", ({ reason, expected }) => {
		expect(organizationSaveErrorMessageOf(reason)).toBe(expected);
	});
});
