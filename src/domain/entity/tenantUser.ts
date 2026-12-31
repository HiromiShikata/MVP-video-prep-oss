import { type DomainResult, fail, succeed } from "../result";

export type MembershipStatus = "active" | "suspended";

export type TenantUser = {
	id: string;
	tenantId: string;
	userId: string;
	status: MembershipStatus;
};

export const suspendTenantUser = (
	tenantUser: TenantUser,
): DomainResult<TenantUser, { reason: "already_suspended" }> =>
	tenantUser.status === "suspended"
		? fail({ reason: "already_suspended" })
		: succeed({ ...tenantUser, status: "suspended" });
