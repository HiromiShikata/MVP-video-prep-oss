import { describe, expect, it } from "vitest";
import type { TenantUserRecord } from "../../../api/tenantRecords";
import {
	organizationListItemsOf,
	organizationNameError,
	organizationStatusBadge,
} from "./organizationListItem";

const member = (organizationIds: string[]): TenantUserRecord => ({
	id: "u",
	userId: "user",
	email: "user@example.com",
	name: "User",
	displayLanguage: "ja",
	status: "active",
	organizationIds,
	roleIds: [],
});

describe("organizationListItemsOf", () => {
	it.each([
		{
			name: "counts the members of each organization",
			users: [member(["o1"]), member(["o1", "o2"])],
			expected: [2, 1],
		},
		{
			name: "members that cannot be read give no count",
			users: null,
			expected: [null, null],
		},
	])("$name", ({ users, expected }) => {
		const items = organizationListItemsOf(
			[
				{ id: "o1", tenantId: "t1", name: "Team A", status: "active" },
				{ id: "o2", tenantId: "t1", name: "Team B", status: "suspended" },
			],
			users,
		);
		expect(items.map((item) => item.memberCount)).toEqual(expected);
	});
});

describe("organizationStatusBadge", () => {
	it.each([
		{ status: "active" as const, label: "有効" },
		{ status: "suspended" as const, label: "停止中" },
	])("$status is shown as $label", ({ status, label }) => {
		expect(organizationStatusBadge(status).label).toBe(label);
	});
});

describe("organizationNameError", () => {
	it.each([
		{ name: "Team A", expected: null },
		{ name: "  ", expected: "組織の名前を入力してください。" },
		{
			name: "a".repeat(101),
			expected: "組織の名前は 100 文字以内で入力してください。",
		},
		{ name: "a".repeat(100), expected: null },
	])("'$name' gives $expected", ({ name, expected }) => {
		expect(organizationNameError(name)).toBe(expected);
	});
});
