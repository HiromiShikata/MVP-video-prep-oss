import { canOperate, type SessionState } from "../../../session/session";

export type TenantUserChangeDraft = {
	organizationIds: ReadonlyArray<string>;
	roleIds: ReadonlyArray<string>;
};

export type TenantUserChangeBody = {
	organizationIds: ReadonlyArray<string>;
	roleIds: ReadonlyArray<string>;
};

const GENERAL_CHANGE_FAILURE_MESSAGE =
	"変更できませんでした。時間をおいて再度お試しください。";

export const tenantUserChangeDraftOf = (user: {
	organizationIds: ReadonlyArray<string>;
	roleIds: ReadonlyArray<string>;
}): TenantUserChangeDraft => ({
	organizationIds: user.organizationIds,
	roleIds: user.roleIds,
});

const toggleId = (
	selected: ReadonlyArray<string>,
	id: string,
): ReadonlyArray<string> =>
	selected.includes(id)
		? selected.filter((selectedId) => selectedId !== id)
		: [...selected, id];

export const toggleTenantUserOrganizationId = (
	selected: ReadonlyArray<string>,
	organizationId: string,
): ReadonlyArray<string> => toggleId(selected, organizationId);

export const toggleTenantUserRoleId = (
	selected: ReadonlyArray<string>,
	roleId: string,
): ReadonlyArray<string> => toggleId(selected, roleId);

export const tenantUserChangeBodyOf = (
	draft: TenantUserChangeDraft,
): TenantUserChangeBody => ({
	organizationIds: draft.organizationIds,
	roleIds: draft.roleIds,
});

/** Changing a member's organizations and roles needs the invite operation of the user and organization permission. */
export const canChangeTenantUser = (session: SessionState): boolean =>
	canOperate(session, "user_invitation", "invite");

export const tenantUserChangeErrorMessageOf = (reason: string): string => {
	switch (reason) {
		case "wider_than_own_permission":
			return "自分が持たないロールは付けられません。";
		case "organization_suspended":
			return "停止中の組織は選べません。";
		case "role_not_found":
			return "選んだロールが見つかりません。";
		case "last_owner":
			return "最後のオーナーの組織とロールは変えられません。";
		default:
			return GENERAL_CHANGE_FAILURE_MESSAGE;
	}
};
