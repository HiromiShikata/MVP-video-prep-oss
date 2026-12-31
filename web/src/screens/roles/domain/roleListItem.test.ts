import { describe, expect, it } from "vitest";
import type { RoleRecord, TenantUserRecord } from "../../../api/tenantRecords";
import {
	roleKindLabel,
	roleListItemsOf,
	validateRoleName,
} from "./roleListItem";

describe("roleKindLabel", () => {
	it.each([
		{ kind: "owner" as const, label: "固定" },
		{ kind: "custom" as const, label: "作成" },
	])("$kind is shown as $label", ({ kind, label }) => {
		expect(roleKindLabel(kind)).toBe(label);
	});
});

describe("roleListItemsOf", () => {
	const roles: RoleRecord[] = [
		{
			id: "r1",
			tenantId: "t1",
			name: "Editor",
			kind: "custom",
			permissions: [],
			organizationIds: [],
		},
	];
	const user = (roleIds: string[]): TenantUserRecord => ({
		id: "u",
		userId: "user",
		email: "user@example.com",
		name: "User",
		displayLanguage: "ja",
		status: "active",
		organizationIds: [],
		roleIds,
	});

	it.each([
		{
			name: "counts the members holding the role",
			users: [user(["r1"]), user(["r2"]), user(["r1"])],
			expected: 2,
		},
		{
			name: "members that cannot be read give no count",
			users: null,
			expected: null,
		},
	])("$name", ({ users, expected }) => {
		expect(roleListItemsOf(roles, users)[0]?.memberCount).toBe(expected);
	});
});

describe("validateRoleName", () => {
	it.each([
		{ name: "Editor", expected: null },
		{ name: "  ", expected: "ロールの名前を入力してください。" },
		{
			name: "a".repeat(101),
			expected: "ロールの名前は 100 文字以内にしてください。",
		},
	])("'$name' gives $expected", ({ name, expected }) => {
		expect(validateRoleName(name)).toBe(expected);
	});
});
