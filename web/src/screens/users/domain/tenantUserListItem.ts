import type {
	ApiMembershipStatus,
	OrganizationRecord,
	RoleRecord,
	TenantUserRecord,
} from "../../../api/tenantRecords";
import type { StatusTone } from "../../../components/ui/StatusBadge";
import { namesOfIds } from "../../../format/selection";

/** One member of the tenant as listed on the users screen. */
export type TenantUserListItem = {
	id: string;
	email: string;
	name: string;
	status: ApiMembershipStatus;
	organizationIds: ReadonlyArray<string>;
	roleIds: ReadonlyArray<string>;
	organizationNames: ReadonlyArray<string>;
	roleNames: ReadonlyArray<string>;
};

/** The organizations and roles of the members, joined to their names. */
export const tenantUserListItemsOf = (
	users: ReadonlyArray<TenantUserRecord>,
	organizations: ReadonlyArray<OrganizationRecord>,
	roles: ReadonlyArray<RoleRecord>,
): ReadonlyArray<TenantUserListItem> =>
	users.map((user) => ({
		id: user.id,
		email: user.email,
		name: user.name,
		status: user.status,
		organizationIds: user.organizationIds,
		roleIds: user.roleIds,
		organizationNames: namesOfIds(user.organizationIds, organizations),
		roleNames: namesOfIds(user.roleIds, roles),
	}));

export type MembershipStatusBadge = {
	tone: StatusTone;
	label: string;
};

export const membershipStatusBadge = (
	status: ApiMembershipStatus,
): MembershipStatusBadge =>
	status === "active"
		? { tone: "success", label: "有効" }
		: { tone: "neutral", label: "停止中" };

/** Only an active member can be stopped. */
export const canSuspendTenantUser = (user: TenantUserListItem): boolean =>
	user.status === "active";

/** The organizations and roles a member is changed to. */
export type TenantUserEditDraft = {
	organizationIds: ReadonlyArray<string>;
	roleIds: ReadonlyArray<string>;
};

export const tenantUserEditDraftOf = (
	user: TenantUserListItem,
): TenantUserEditDraft => ({
	organizationIds: user.organizationIds,
	roleIds: user.roleIds,
});
