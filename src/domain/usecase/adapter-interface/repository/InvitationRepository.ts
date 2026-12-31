import type { Invitation } from "../../../entity/invitation";

export interface InvitationRepository {
	findByTokenHash(tokenHash: string): Promise<Invitation | null>;
	save(invitation: Invitation): Promise<void>;
}
