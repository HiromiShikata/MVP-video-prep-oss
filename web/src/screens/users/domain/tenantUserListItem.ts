import type { MembershipStatus } from "../../../../../src/domain/entity/tenantUser";
import type { StatusTone } from "../../../components/ui/StatusBadge";

export type TenantUserApiItem = {
	id: string;
	email: string;
	name: string;
	status: MembershipStatus;
	organizationIds: ReadonlyArray<string>;
	roleIds: ReadonlyArray<string>;
};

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
