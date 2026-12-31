import { type DomainResult, fail, succeed } from "../result";
import {
	parseUtcTimestamp,
	type Timestamp,
	type TimestampError,
} from "./timestamp";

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
): DomainResult<InvitationState, TimestampError> => {
	const nowEpoch = parseUtcTimestamp(now);
	const expiresEpoch = parseUtcTimestamp(invitation.expiresAt);
	const cancelledEpoch =
		invitation.cancelledAt === null
			? succeed(null)
			: parseUtcTimestamp(invitation.cancelledAt);
	const usedEpoch =
		invitation.usedAt === null
			? succeed(null)
			: parseUtcTimestamp(invitation.usedAt);
	if (!nowEpoch.ok) {
		return nowEpoch;
	}
	if (!expiresEpoch.ok) {
		return expiresEpoch;
	}
	if (!cancelledEpoch.ok) {
		return cancelledEpoch;
	}
	if (!usedEpoch.ok) {
		return usedEpoch;
	}
	if (invitation.usedAt !== null) {
		return succeed("used");
	}
	if (invitation.cancelledAt !== null) {
		return succeed("cancelled");
	}
	return succeed(nowEpoch.value >= expiresEpoch.value ? "expired" : "valid");
};

export type InvitationAcceptanceError =
	TimestampError | { reason: Exclude<InvitationState, "valid"> };

export const judgeInvitationAcceptance = (
	invitation: Invitation,
	now: Timestamp,
): DomainResult<Invitation, InvitationAcceptanceError> => {
	const state = resolveInvitationState(invitation, now);
	if (!state.ok) {
		return fail(state.error);
	}
	return state.value === "valid"
		? succeed(invitation)
		: fail({ reason: state.value });
};
