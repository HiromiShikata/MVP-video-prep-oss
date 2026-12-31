import { type DomainResult, fail, succeed } from "../result";
import { parseUtcTimestamp, type Timestamp } from "./timestamp";

export type TenantStatus = "active" | "suspended";

export type Tenant = {
	id: string;
	name: string;
	status: TenantStatus;
	sourceMediaRetentionDays: number;
	createdAt: Timestamp;
};

export type TenantInput = Omit<Tenant, "status">;

export type TenantError =
	| { reason: "name_empty" }
	| { reason: "retention_days_not_positive_integer" }
	| { reason: "created_at_not_utc" };

export const createTenant = (
	input: TenantInput,
): DomainResult<Tenant, TenantError> => {
	if (input.name.trim() === "") {
		return fail({ reason: "name_empty" });
	}
	if (
		!Number.isInteger(input.sourceMediaRetentionDays) ||
		input.sourceMediaRetentionDays < 1
	) {
		return fail({ reason: "retention_days_not_positive_integer" });
	}
	if (!parseUtcTimestamp(input.createdAt).ok) {
		return fail({ reason: "created_at_not_utc" });
	}
	return succeed({ ...input, status: "active" });
};
