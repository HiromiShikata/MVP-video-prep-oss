import type { MembershipStatus } from "../../../../../src/domain/entity/tenantUser";
import type { StatusTone } from "../../../components/ui/StatusBadge";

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
