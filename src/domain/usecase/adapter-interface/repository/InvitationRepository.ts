import type { Invitation } from "../../../entity/invitation";

export type InvitationAssignment = {
	roleId: string;
	organizationIds: readonly string[];
};

export type InvitationRecord = {
	invitation: Invitation;
	assignment: InvitationAssignment;
};

export interface InvitationRepository {
	findByTokenHash(tokenHash: string): Promise<InvitationRecord | null>;
	findById?(
		tenantId: string,
		invitationId: string,
	): Promise<InvitationRecord | null>;
	findByTenant(tenantId: string): Promise<readonly InvitationRecord[]>;
	save(record: InvitationRecord): Promise<void>;
}
