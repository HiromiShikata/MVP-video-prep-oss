import type { GrantedRolePermission, RolePermissionDraft } from "./roleDraft";

export type OrganizationOption = {
	id: string;
	name: string;
};

export type OrganizationPickerItem = {
	id: string;
	name: string;
	checked: boolean;
};

export type RoleUpdateBody = {
	name: string;
	permissions: ReadonlyArray<GrantedRolePermission>;
	organizationIds: ReadonlyArray<string>;
};

const ORGANIZATION_SCOPE_EMPTY_MESSAGE =
	"見られる組織を一つ以上選んでください。";

export const hasOrganizationScopeDraft = (
	drafts: ReadonlyArray<RolePermissionDraft>,
): boolean => drafts.some((draft) => draft.visibleScope === "organization");

export const showsOrganizationPicker = (
	canEdit: boolean,
	drafts: ReadonlyArray<RolePermissionDraft>,
): boolean => canEdit && hasOrganizationScopeDraft(drafts);

export const toggleRoleOrganizationId = (
	selected: ReadonlyArray<string>,
	organizationId: string,
): ReadonlyArray<string> =>
	selected.includes(organizationId)
		? selected.filter((id) => id !== organizationId)
		: [...selected, organizationId];

export const organizationPickerItemsOf = (
	organizations: ReadonlyArray<OrganizationOption>,
	selected: ReadonlyArray<string>,
): ReadonlyArray<OrganizationPickerItem> =>
	organizations.map((organization) => ({
		id: organization.id,
		name: organization.name,
		checked: selected.includes(organization.id),
	}));

export const roleUpdateBodyOf = (
	roleName: string,
	permissions: ReadonlyArray<GrantedRolePermission>,
	organizationIds: ReadonlyArray<string>,
): RoleUpdateBody => ({
	name: roleName.trim(),
	permissions,
	organizationIds,
});

export const organizationScopeErrorOf = (reason: string): string | null =>
	reason === "organization_scope_empty"
		? ORGANIZATION_SCOPE_EMPTY_MESSAGE
		: null;
