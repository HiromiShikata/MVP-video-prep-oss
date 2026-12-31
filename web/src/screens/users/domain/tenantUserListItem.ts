import type { MembershipStatus } from "../../../../../src/domain/entity/tenantUser";
import type { StatusTone } from "../../../components/ui/StatusBadge";

/** One member as `GET /api/tenants/{tenantId}/users` answers it: organizations and roles by id. */
export type TenantUserApiItem = {
	id: string;
	email: string;
	name: string;
	status: MembershipStatus;
	organizationIds: ReadonlyArray<string>;
	roleIds: ReadonlyArray<string>;
};

/** One member of the tenant as listed on the users screen. */
export type TenantUserListItem = {
	id: string;
	email: string;
	name: string;
	status: MembershipStatus;
	organizationNames: ReadonlyArray<string>;
	roleNames: ReadonlyArray<string>;
};

export type MembershipStatusBadge = {
	tone: StatusTone;
	label: string;
};

export const membershipStatusBadge = (
	status: MembershipStatus,
): MembershipStatusBadge =>
	status === "active"
		? { tone: "success", label: "有効" }
		: { tone: "neutral", label: "停止中" };

/** Only an active member can be stopped. */
export const canSuspendTenantUser = (user: TenantUserListItem): boolean =>
	user.status === "active";

const namesOf = (
	ids: ReadonlyArray<string>,
	nameById: ReadonlyMap<string, string>,
): ReadonlyArray<string> =>
	ids.flatMap((id) => {
		const name = nameById.get(id);
		return name === undefined ? [] : [name];
	});

/** Shapes the members the API answers into the rows the users screen lists. */
export const tenantUserListItemsOf = (
	users: ReadonlyArray<TenantUserApiItem>,
	organizationNameById: ReadonlyMap<string, string>,
	roleNameById: ReadonlyMap<string, string>,
): ReadonlyArray<TenantUserListItem> =>
	users.map((user) => ({
		id: user.id,
		email: user.email,
		name: user.name,
		status: user.status,
		organizationNames: namesOf(user.organizationIds, organizationNameById),
		roleNames: namesOf(user.roleIds, roleNameById),
	}));
