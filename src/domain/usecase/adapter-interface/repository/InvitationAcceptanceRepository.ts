import type { Session } from "./SessionRepository";
import type { TenantUser } from "../../../entity/tenantUser";
import type { TenantUserOrganization } from "../../../entity/tenantUserOrganization";
import type { TenantUserRole } from "../../../entity/tenantUserRole";
import type { User } from "../../../entity/user";
import type { Timestamp } from "../../../entity/timestamp";

export interface InvitationAcceptanceRepository {
	acceptBatch(input: {
		invitationId: string;
		usedAt: Timestamp;
		newUser: User | null;
		passwordUpdate: { userId: string; passwordHash: string } | null;
		tenantUser: TenantUser;
		tenantUserRoles: readonly TenantUserRole[];
		tenantUserOrganizations: readonly TenantUserOrganization[];
		session: Session;
	}): Promise<"accepted" | "not_accepted">;
}
