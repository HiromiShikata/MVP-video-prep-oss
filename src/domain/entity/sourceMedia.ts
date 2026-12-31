import { type DomainResult, fail, succeed } from "../result";
import {
	addSecondsToTimestamp,
	parseUtcTimestamp,
	type Timestamp,
	type TimestampError,
} from "./timestamp";
import type { ProcessingState } from "./processingState";
import { isValidSourceMediaRetentionDays } from "./tenant";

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
	contentType?: string;
};

export type VideoContentType = "video/mp4" | "video/webm" | "video/quicktime";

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
	contentType?: VideoContentType;
};

export type SourceMediaRegistrationError =
	| { reason: "rights_not_confirmed" }
	| { reason: "rights_confirmed_at_missing" }
	| { reason: "registrant_missing" }
	| { reason: "name_empty" }
	| { reason: "duration_not_positive" }
	| { reason: "retention_days_out_of_range" }
	| TimestampError;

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
	const registeredAt = parseUtcTimestamp(input.registeredAt);
	if (!registeredAt.ok) {
		return fail(registeredAt.error);
	}
	const rightsConfirmedAt = parseUtcTimestamp(input.rightsConfirmedAt);
	if (!rightsConfirmedAt.ok) {
		return fail(rightsConfirmedAt.error);
	}
	if (!isValidSourceMediaRetentionDays(input.sourceMediaRetentionDays)) {
		return fail({ reason: "retention_days_out_of_range" });
	}
	const retentionExpiresAt = calculateRetentionExpiry(
		input.registeredAt,
		input.sourceMediaRetentionDays,
	);
	if (!retentionExpiresAt.ok) {
		return fail(retentionExpiresAt.error);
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
		retentionExpiresAt: retentionExpiresAt.value,
		contentType: input.contentType ?? "video/mp4",
	});
};

export const calculateRetentionExpiry = (
	registeredAt: Timestamp,
	retentionDays: number,
): DomainResult<Timestamp, TimestampError> =>
	addSecondsToTimestamp(registeredAt, retentionDays * 24 * 60 * 60);

export const isRetentionExpired = (
	retentionExpiresAt: Timestamp,
	now: Timestamp,
): DomainResult<boolean, TimestampError> => {
	const expires = parseUtcTimestamp(retentionExpiresAt);
	const current = parseUtcTimestamp(now);
	if (!expires.ok) {
		return fail(expires.error);
	}
	if (!current.ok) {
		return fail(current.error);
	}
	return succeed(current.value >= expires.value);
};
