import { describe, expect, it } from "vitest";
import { roleDraftsOf, type GrantedRolePermission } from "./roleDraft";
import {
	hasOrganizationScopeDraft,
	organizationPickerItemsOf,
	organizationScopeErrorOf,
	roleUpdateBodyOf,
	showsOrganizationPicker,
	toggleRoleOrganizationId,
} from "./roleOrganizationScope";

const organizationScopeDrafts = roleDraftsOf([
	{
		permissionCode: "style_guide",
		operations: ["view"],
		visibleScope: "organization",
	},
]);

const tenantScopeDrafts = roleDraftsOf([
	{
		permissionCode: "style_guide",
		operations: ["view"],
		visibleScope: "tenant",
	},
]);

describe("hasOrganizationScopeDraft", () => {
	it.each<{
		name: string;
		drafts: ReturnType<typeof roleDraftsOf>;
		expected: boolean;
	}>([
		{
			name: "a permission with the 指定組織 range needs the organization choice",
			drafts: organizationScopeDrafts,
			expected: true,
		},
		{
			name: "a permission with only the 全体 range does not",
			drafts: tenantScopeDrafts,
			expected: false,
		},
		{
			name: "a role with no permission row does not",
			drafts: roleDraftsOf([]),
			expected: false,
		},
	])("$name", ({ drafts, expected }) => {
		expect(hasOrganizationScopeDraft(drafts)).toBe(expected);
	});
});

describe("showsOrganizationPicker", () => {
	it.each<{
		name: string;
		canEdit: boolean;
		drafts: ReturnType<typeof roleDraftsOf>;
		expected: boolean;
	}>([
		{
			name: "an editor with a 指定組織 range sees the organization choice",
			canEdit: true,
			drafts: organizationScopeDrafts,
			expected: true,
		},
		{
			name: "a viewer without edit permission does not see the choice even with a 指定組織 range",
			canEdit: false,
			drafts: organizationScopeDrafts,
			expected: false,
		},
		{
			name: "an editor without any 指定組織 range does not see the choice",
			canEdit: true,
			drafts: tenantScopeDrafts,
			expected: false,
		},
	])("$name", ({ canEdit, drafts, expected }) => {
		expect(showsOrganizationPicker(canEdit, drafts)).toBe(expected);
	});
});

describe("toggleRoleOrganizationId", () => {
	it.each<{
		name: string;
		selected: ReadonlyArray<string>;
		organizationId: string;
		expected: ReadonlyArray<string>;
	}>([
		{
			name: "choosing an organization adds it",
			selected: [],
			organizationId: "o1",
			expected: ["o1"],
		},
		{
			name: "choosing another organization keeps the chosen ones",
			selected: ["o1"],
			organizationId: "o2",
			expected: ["o1", "o2"],
		},
		{
			name: "choosing a chosen organization removes it",
			selected: ["o1", "o2"],
			organizationId: "o1",
			expected: ["o2"],
		},
	])("$name", ({ selected, organizationId, expected }) => {
		expect(toggleRoleOrganizationId(selected, organizationId)).toEqual(
			expected,
		);
	});
});

describe("organizationPickerItemsOf", () => {
	const organizations = [
		{ id: "o1", name: "Example Team" },
		{ id: "o2", name: "Other Team" },
	];

	it.each<{
		name: string;
		selected: ReadonlyArray<string>;
		expected: ReadonlyArray<{ id: string; name: string; checked: boolean }>;
	}>([
		{
			name: "the organization the role already sees is shown checked",
			selected: ["o2"],
			expected: [
				{ id: "o1", name: "Example Team", checked: false },
				{ id: "o2", name: "Other Team", checked: true },
			],
		},
		{
			name: "no saved organization leaves every item unchecked",
			selected: [],
			expected: [
				{ id: "o1", name: "Example Team", checked: false },
				{ id: "o2", name: "Other Team", checked: false },
			],
		},
		{
			name: "a saved id that is no longer a tenant organization is ignored",
			selected: ["missing"],
			expected: [
				{ id: "o1", name: "Example Team", checked: false },
				{ id: "o2", name: "Other Team", checked: false },
			],
		},
	])("$name", ({ selected, expected }) => {
		expect(organizationPickerItemsOf(organizations, selected)).toEqual(
			expected,
		);
	});
});

describe("roleUpdateBodyOf", () => {
	const granted: ReadonlyArray<GrantedRolePermission> = [
		{
			permissionCode: "style_guide",
			operations: ["view"],
			visibleScope: "organization",
		},
	];

	it.each<{
		name: string;
		roleName: string;
		permissions: ReadonlyArray<GrantedRolePermission>;
		organizationIds: ReadonlyArray<string>;
		expected: {
			name: string;
			permissions: ReadonlyArray<GrantedRolePermission>;
			organizationIds: ReadonlyArray<string>;
		};
	}>([
		{
			name: "sends the trimmed name, the permissions and the chosen organization ids",
			roleName: "  Editor  ",
			permissions: granted,
			organizationIds: ["o1", "o2"],
			expected: {
				name: "Editor",
				permissions: granted,
				organizationIds: ["o1", "o2"],
			},
		},
		{
			name: "sends an empty organization list when no organization is chosen",
			roleName: "Viewer",
			permissions: [],
			organizationIds: [],
			expected: { name: "Viewer", permissions: [], organizationIds: [] },
		},
	])("$name", ({ roleName, permissions, organizationIds, expected }) => {
		expect(roleUpdateBodyOf(roleName, permissions, organizationIds)).toEqual(
			expected,
		);
	});
});

describe("organizationScopeErrorOf", () => {
	it.each<{ name: string; reason: string; expected: string | null }>([
		{
			name: "the API answer organization_scope_empty is shown as a message at the list",
			reason: "organization_scope_empty",
			expected: "見られる組織を一つ以上選んでください。",
		},
		{
			name: "another failure reason is not an organization message",
			reason: "name_empty",
			expected: null,
		},
	])("$name", ({ reason, expected }) => {
		expect(organizationScopeErrorOf(reason)).toBe(expected);
	});
});
