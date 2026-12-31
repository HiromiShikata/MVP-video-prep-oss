import { type DomainResult, fail, succeed } from "../result";
import { timestampToEpochMilliseconds, type Timestamp } from "./timestamp";

export type Invitation = {
	id: string;
	tenantId: string;
	email: string;
	tokenHash: string;
	expiresAt: Timestamp;
	cancelledAt: Timestamp | null;
	usedAt: Timestamp | null;
};

export type InvitationState = "valid" | "expired" | "cancelled" | "used";

export const resolveInvitationState = (
	invitation: Invitation,
	now: Timestamp,
): InvitationState => {
	if (invitation.usedAt !== null) {
		return "used";
	}
	if (invitation.cancelledAt !== null) {
		return "cancelled";
	}
	if (
		timestampToEpochMilliseconds(now) >=
		timestampToEpochMilliseconds(invitation.expiresAt)
	) {
		return "expired";
	}
	return "valid";
};

export type InvitationAcceptanceError = {
	reason: Exclude<InvitationState, "valid">;
};

export const judgeInvitationAcceptance = (
	invitation: Invitation,
	now: Timestamp,
): DomainResult<Invitation, InvitationAcceptanceError> => {
	const state = resolveInvitationState(invitation, now);
	return state === "valid" ? succeed(invitation) : fail({ reason: state });
};
