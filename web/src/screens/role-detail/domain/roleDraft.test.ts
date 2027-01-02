import { describe, expect, it } from "vitest";
import {
	changeRoleScope,
	grantedPermissionsOf,
	hasRoleDraftErrors,
	ROLE_NAME_EMPTY_MESSAGE,
	roleDraftsOf,
	SCOPE_REQUIRED_MESSAGE,
	toggleRoleOperation,
	validateRoleDraft,
	type RolePermissionDraft,
} from "./roleDraft";

const emptyDrafts = roleDraftsOf([]);

const draftFor = (
	drafts: ReadonlyArray<RolePermissionDraft>,
	code: RolePermissionDraft["permissionCode"],
): RolePermissionDraft => {
	const draft = drafts.find((item) => item.permissionCode === code);
	if (draft === undefined) {
		throw new Error(`no draft for ${code}`);
	}
	return draft;
};

describe("roleDraftsOf", () => {
	it("makes one row per permission, empty where the role holds nothing", () => {
		expect(emptyDrafts).toHaveLength(7);
		expect(emptyDrafts.every((draft) => draft.operations.length === 0)).toBe(
			true,
		);
	});

	it("fills a row from the operations and range the role holds", () => {
		const drafts = roleDraftsOf([
			{
				permissionCode: "style_guide",
				operations: ["view", "edit"],
				visibleScope: "organization",
			},
		]);
		expect(draftFor(drafts, "style_guide")).toEqual({
			permissionCode: "style_guide",
			operations: ["view", "edit"],
			visibleScope: "organization",
		});
	});
});

describe("toggleRoleOperation", () => {
	it.each([
		{
			description: "a permission with several ranges starts without one chosen",
			code: "style_guide" as const,
			expectedScope: null,
		},
		{
			description:
				"a permission with a single range takes it when an operation is chosen",
			code: "role_permission" as const,
			expectedScope: "tenant" as const,
		},
	])("$description", ({ code, expectedScope }) => {
		const drafts = toggleRoleOperation(emptyDrafts, code, "view");
		expect(draftFor(drafts, code).operations).toEqual(["view"]);
		expect(draftFor(drafts, code).visibleScope).toBe(expectedScope);
	});

	it("clearing the last operation clears the range too", () => {
		const once = toggleRoleOperation(emptyDrafts, "media", "view");
		const cleared = toggleRoleOperation(once, "media", "view");
		expect(draftFor(cleared, "media")).toEqual({
			permissionCode: "media",
			operations: [],
			visibleScope: null,
		});
	});
});

describe("validateRoleDraft", () => {
	it.each([
		{
			description: "a name and no operations report nothing",
			roleName: "Editor",
			drafts: emptyDrafts,
			expectedName: null,
			expectedPermissions: {},
		},
		{
			description: "an empty name is reported",
			roleName: "   ",
			drafts: emptyDrafts,
			expectedName: ROLE_NAME_EMPTY_MESSAGE,
			expectedPermissions: {},
		},
		{
			description: "operations without a range are reported on that permission",
			roleName: "Editor",
			drafts: toggleRoleOperation(emptyDrafts, "style_guide", "view"),
			expectedName: null,
			expectedPermissions: { style_guide: SCOPE_REQUIRED_MESSAGE },
		},
		{
			description: "an operation the permission does not have is reported",
			roleName: "Editor",
			drafts: emptyDrafts.map((draft) =>
				draft.permissionCode === "export"
					? {
							...draft,
							operations: ["delete" as const],
							visibleScope: "tenant" as const,
						}
					: draft,
			),
			expectedName: null,
			expectedPermissions: { export: "選べない操作があります。" },
		},
	])(
		"$description",
		({ roleName, drafts, expectedName, expectedPermissions }) => {
			const errors = validateRoleDraft(roleName, drafts);
			expect(errors.name).toBe(expectedName);
			expect(errors.permissions).toEqual(expectedPermissions);
			expect(hasRoleDraftErrors(errors)).toBe(
				expectedName !== null || Object.keys(expectedPermissions).length > 0,
			);
		},
	);
});

describe("grantedPermissionsOf", () => {
	it("keeps the rows that grant an operation within a chosen range", () => {
		const drafts = changeRoleScope(
			toggleRoleOperation(emptyDrafts, "clip_subtitle", "check"),
			"clip_subtitle",
			"own",
		);
		expect(grantedPermissionsOf(drafts)).toEqual([
			{
				permissionCode: "clip_subtitle",
				operations: ["check"],
				visibleScope: "own",
			},
		]);
	});

	it("drops a row that has operations but no range", () => {
		const drafts = toggleRoleOperation(emptyDrafts, "export", "view");
		expect(grantedPermissionsOf(drafts)).toEqual([]);
	});
});
