import { describe, expect, it } from "vitest";
import {
	canSuspendTenantUser,
	membershipStatusBadge,
	type TenantUserListItem,
} from "./tenantUserListItem";

const member: TenantUserListItem = {
	id: "tu1",
	email: "member@example.com",
	name: "Example Member",
	status: "active",
	organizationNames: [],
	roleNames: [],
};

describe("membershipStatusBadge", () => {
	it.each([
		{ status: "active" as const, tone: "success", label: "有効" },
		{ status: "suspended" as const, tone: "neutral", label: "停止中" },
	])("$status shows $label as $tone", ({ status, tone, label }) => {
		expect(membershipStatusBadge(status)).toEqual({ tone, label });
	});
});

describe("canSuspendTenantUser", () => {
	it.each([
		{ status: "active" as const, expected: true },
		{ status: "suspended" as const, expected: false },
	])("a $status member can be stopped: $expected", ({ status, expected }) => {
		expect(canSuspendTenantUser({ ...member, status })).toBe(expected);
	});
});
