import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";

export const errorResponse = (
	c: Context,
	status: ContentfulStatusCode,
	code: string,
	extra: Record<string, unknown> = {},
) => c.json({ error: { code, ...extra } }, status);

// Maps every failure reason of a use case to an HTTP status and a stable error code.
export const failureStatus: Readonly<
	Record<string, { status: ContentfulStatusCode; code: string }>
> = {
	invalid_credentials: { status: 401, code: "invalid_credentials" },
	too_many_sign_in_attempts: { status: 429, code: "too_many_sign_in_attempts" },
	unauthenticated: { status: 401, code: "unauthenticated" },
	other_tenant: { status: 404, code: "not_found" },
	suspended_user: { status: 403, code: "suspended_user" },
	not_granted: { status: 403, code: "permission_denied" },
	out_of_visible_scope: { status: 403, code: "permission_denied" },
	not_super_admin: { status: 403, code: "permission_denied" },
	current_password_mismatch: { status: 403, code: "current_password_mismatch" },
	password_mismatch: { status: 403, code: "password_mismatch" },
	tenant_suspended: { status: 403, code: "tenant_suspended" },
	tenant_not_found: { status: 404, code: "not_found" },
	invitation_not_found: { status: 404, code: "not_found" },
	already_member: { status: 409, code: "already_member" },
	used: { status: 409, code: "invitation_used" },
	already_cancelled: { status: 409, code: "already_cancelled" },
	invitation_target_not_found: { status: 404, code: "not_found" },
	expired: { status: 410, code: "invitation_expired" },
	cancelled: { status: 410, code: "invitation_cancelled" },
	name_empty: { status: 422, code: "validation_failed" },
	email_invalid: { status: 422, code: "validation_failed" },
	password_too_short: { status: 422, code: "validation_failed" },
	password_too_long: { status: 422, code: "validation_failed" },
	role_not_found: { status: 422, code: "validation_failed" },
	organization_not_found: { status: 422, code: "validation_failed" },
	organization_suspended: { status: 422, code: "validation_failed" },
	retention_days_not_positive_integer: {
		status: 422,
		code: "validation_failed",
	},
	super_admin_role_not_assignable_in_tenant: {
		status: 422,
		code: "validation_failed",
	},
	tenant_mismatch: { status: 422, code: "validation_failed" },
	already_suspended: { status: 409, code: "already_suspended" },
	self_suspension: { status: 409, code: "self_suspension" },
	tenant_user_not_found: { status: 404, code: "not_found" },
	organization_target_not_found: { status: 404, code: "not_found" },
	role_target_not_found: { status: 404, code: "not_found" },
	wider_than_own_permission: { status: 403, code: "permission_denied" },
	last_owner: { status: 409, code: "last_owner" },
	fixed_role: { status: 409, code: "fixed_role" },
	role_in_use: { status: 409, code: "role_in_use" },
	name_duplicated: { status: 409, code: "name_duplicated" },
	already_active: { status: 409, code: "already_active" },
	name_too_long: { status: 422, code: "validation_failed" },
	invalid_role_permission: { status: 422, code: "validation_failed" },
	organization_scope_empty: { status: 422, code: "validation_failed" },
	role_required: { status: 422, code: "validation_failed" },
	csv_invalid: { status: 422, code: "validation_failed" },
};

export const failureResponse = (c: Context, reason: string) => {
	const mapped = failureStatus[reason] ?? {
		status: 500,
		code: "internal_error",
	};
	return errorResponse(
		c,
		mapped.status,
		mapped.code,
		mapped.code === "validation_failed" || reason === "role_target_not_found"
			? { reason }
			: {},
	);
};
