import type { Organization } from "../../../entity/organization";
import type { InvitationRecord } from "./InvitationRepository";
import type { User } from "../../../entity/user";
import type { UserOrganizationImport } from "../../../entity/userOrganizationImport";

export interface UserOrganizationImportRepository {
	registerBatch(input: {
		record: UserOrganizationImport;
		organizations: readonly Organization[];
		users: readonly User[];
		kind: "users" | "organizations";
		invitations: readonly InvitationRecord[];
	}): Promise<void>;
}
