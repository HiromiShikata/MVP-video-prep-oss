import { type DomainResult, fail, succeed } from "../result";
import {
	addSecondsToTimestamp,
	timestampToEpochMilliseconds,
	type Timestamp,
} from "./timestamp";
import type { ProcessingState } from "./processingState";

export type SourceMedia = {
	id: string;
	tenantId: string;
	name: string;
	fileKey: string;
	durationSeconds: number;
	processingState: ProcessingState;
	rightsConfirmedAt: Timestamp;
	registeredByTenantUserId: string;
	registeredAt: Timestamp;
	retentionExpiresAt: Timestamp;
};

export type SourceMediaRegistrationInput = {
	id: string;
	tenantId: string;
	name: string;
	fileKey: string;
	durationSeconds: number;
	rightsConfirmed: boolean;
	rightsConfirmedAt: Timestamp | null;
	registeredByTenantUserId: string | null;
	registeredAt: Timestamp;
	sourceMediaRetentionDays: number;
};

export type SourceMediaRegistrationError =
	| { reason: "rights_not_confirmed" }
	| { reason: "rights_confirmed_at_missing" }
	| { reason: "registrant_missing" }
	| { reason: "name_empty" }
	| { reason: "duration_not_positive" };

export const registerSourceMedia = (
	input: SourceMediaRegistrationInput,
): DomainResult<SourceMedia, SourceMediaRegistrationError> => {
	if (!input.rightsConfirmed) {
		return fail({ reason: "rights_not_confirmed" });
	}
	if (input.rightsConfirmedAt === null) {
		return fail({ reason: "rights_confirmed_at_missing" });
	}
	if (input.registeredByTenantUserId === null) {
		return fail({ reason: "registrant_missing" });
	}
	if (input.name.trim() === "") {
		return fail({ reason: "name_empty" });
	}
	if (!(input.durationSeconds > 0)) {
		return fail({ reason: "duration_not_positive" });
	}
	return succeed({
		id: input.id,
		tenantId: input.tenantId,
		name: input.name,
		fileKey: input.fileKey,
		durationSeconds: input.durationSeconds,
		processingState: { kind: "waiting" },
		rightsConfirmedAt: input.rightsConfirmedAt,
		registeredByTenantUserId: input.registeredByTenantUserId,
		registeredAt: input.registeredAt,
		retentionExpiresAt: calculateRetentionExpiry(
			input.registeredAt,
			input.sourceMediaRetentionDays,
		),
	});
};

export const calculateRetentionExpiry = (
	registeredAt: Timestamp,
	retentionDays: number,
): Timestamp =>
	addSecondsToTimestamp(registeredAt, retentionDays * 24 * 60 * 60);

export const isRetentionExpired = (
	retentionExpiresAt: Timestamp,
	now: Timestamp,
): boolean =>
	timestampToEpochMilliseconds(now) >=
	timestampToEpochMilliseconds(retentionExpiresAt);
