import { describe, expect, it } from "vitest";
import type { TenantUserRecord } from "../../../api/tenantRecords";
import {
	canSuspendTenantUser,
	membershipStatusBadge,
	tenantUserListItemsOf,
} from "./tenantUserListItem";

const user = (overrides: Partial<TenantUserRecord>): TenantUserRecord => ({
	id: "u1",
	userId: "user-1",
	email: "user-1@example.com",
	name: "Example User 1",
	displayLanguage: "ja",
	status: "active",
	organizationIds: ["o1", "o2"],
	roleIds: ["r1"],
	...overrides,
});

describe("tenantUserListItemsOf", () => {
	it("joins organization and role ids to their names and drops unknown ids", () => {
		const items = tenantUserListItemsOf(
			[user({ organizationIds: ["o2", "gone"] })],
			[
				{ id: "o1", tenantId: "t1", name: "Team A", status: "active" },
				{ id: "o2", tenantId: "t1", name: "Team B", status: "active" },
			],
			[
				{
					id: "r1",
					tenantId: "t1",
					name: "Owner",
					kind: "owner",
					permissions: [],
					organizationIds: [],
				},
			],
		);
		expect(items).toEqual([
			{
				id: "u1",
				email: "user-1@example.com",
				name: "Example User 1",
				status: "active",
				organizationIds: ["o2", "gone"],
				roleIds: ["r1"],
				organizationNames: ["Team B"],
				roleNames: ["Owner"],
			},
		]);
	});
});

describe("membershipStatusBadge", () => {
	it.each([
		{ status: "active" as const, tone: "success", label: "有効" },
		{ status: "suspended" as const, tone: "neutral", label: "停止中" },
	])("$status is shown as $label", ({ status, tone, label }) => {
		expect(membershipStatusBadge(status)).toEqual({ tone, label });
	});
});

describe("canSuspendTenantUser", () => {
	it.each([
		{ status: "active" as const, expected: true },
		{ status: "suspended" as const, expected: false },
	])("a $status member can be stopped: $expected", ({ status, expected }) => {
		const item = tenantUserListItemsOf([user({ status })], [], [])[0];
		expect(item === undefined ? false : canSuspendTenantUser(item)).toBe(
			expected,
		);
	});
});
