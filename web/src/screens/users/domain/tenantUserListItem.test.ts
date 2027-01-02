import { describe, expect, it } from "vitest";
import {
	tenantUserListItemsOf,
	type TenantUserApiItem,
} from "./tenantUserListItem";

const user = (overrides: Partial<TenantUserApiItem>): TenantUserApiItem => ({
	id: "tu-1",
	email: "member@example.com",
	name: "Example Member",
	status: "active",
	organizationIds: [],
	roleIds: [],
	...overrides,
});

describe("tenantUserListItemsOf", () => {
	it.each<{
		name: string;
		users: TenantUserApiItem[];
		organizations: Map<string, string>;
		roles: Map<string, string>;
		expected: Array<{ organizationNames: string[]; roleNames: string[] }>;
	}>([
		{
			name: "turns organization and role ids into their names",
			users: [user({ organizationIds: ["o1", "o2"], roleIds: ["r1"] })],
			organizations: new Map([
				["o1", "Example Org A"],
				["o2", "Example Org B"],
			]),
			roles: new Map([["r1", "Example reviewer"]]),
			expected: [
				{
					organizationNames: ["Example Org A", "Example Org B"],
					roleNames: ["Example reviewer"],
				},
			],
		},
		{
			name: "lists no names for a member with no organization or role",
			users: [user({})],
			organizations: new Map(),
			roles: new Map(),
			expected: [{ organizationNames: [], roleNames: [] }],
		},
		{
			name: "leaves out an id whose name is not loaded",
			users: [
				user({ organizationIds: ["o1", "missing"], roleIds: ["missing"] }),
			],
			organizations: new Map([["o1", "Example Org A"]]),
			roles: new Map(),
			expected: [{ organizationNames: ["Example Org A"], roleNames: [] }],
		},
	])("$name", ({ users, organizations, roles, expected }) => {
		const items = tenantUserListItemsOf(users, organizations, roles);
		expect(
			items.map((item) => ({
				organizationNames: [...item.organizationNames],
				roleNames: [...item.roleNames],
			})),
		).toEqual(expected);
	});
});
