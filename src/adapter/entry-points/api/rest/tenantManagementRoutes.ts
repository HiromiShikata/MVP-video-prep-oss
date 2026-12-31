import { Hono } from "hono";
import type { ApiEnvironment } from "../apiEnvironment";
import { sessionAuthentication } from "../middleware/sessionAuthentication";
import { tenantPermissionActor } from "../middleware/tenantPermissionActor";
import { buildApiUseCases } from "../apiUseCases";
import { errorResponse, failureResponse } from "./errorResponse";
import {
	readOptionalString,
	readOptionalStringArray,
	readRequestBody,
} from "./requestBody";

const permissions = (value: unknown) =>
	Array.isArray(value) &&
	value.every(
		(item) =>
			typeof item === "object" &&
			item !== null &&
			typeof (item as Record<string, unknown>).permissionCode === "string" &&
			Array.isArray((item as Record<string, unknown>).operations) &&
			typeof (item as Record<string, unknown>).visibleScope === "string",
	)
		? (value as {
				permissionCode:
					| "style_guide"
					| "media"
					| "clip_subtitle"
					| "export"
					| "user_invitation"
					| "role_permission"
					| "tenant_setting";
				operations: readonly (
					| "view"
					| "create"
					| "edit"
					| "delete"
					| "register"
					| "check"
					| "execute"
					| "import"
					| "invite"
					| "suspend"
				)[];
				visibleScope: "tenant" | "organization" | "own";
			}[])
		: undefined;
export const tenantManagementRoutes = new Hono<ApiEnvironment>()
	.use("/:tenantId", sessionAuthentication, tenantPermissionActor)
	.use("/:tenantId/*", sessionAuthentication, tenantPermissionActor)
	.get("/:tenantId/users", async (c) => {
		const result = await buildApiUseCases(c.env.DB).userList({
			actor: c.get("actor"),
		});
		if (!result.ok) return failureResponse(c, result.error.reason);
		return c.json({ items: result.value, total: result.value.length });
	})
	.patch("/:tenantId/users/:tenantUserId", async (c) => {
		const body = await readRequestBody(c.req.raw);
		if (!body) return errorResponse(c, 400, "invalid_request");
		const result = await buildApiUseCases(c.env.DB).userUpdate({
			actor: c.get("actor"),
			tenantUserId: c.req.param("tenantUserId"),
			organizationIds:
				body.organizationIds === undefined
					? undefined
					: readOptionalStringArray(body, "organizationIds"),
			roleIds:
				body.roleIds === undefined
					? undefined
					: readOptionalStringArray(body, "roleIds"),
			status:
				body.status === "active" || body.status === "suspended"
					? body.status
					: undefined,
		});
		if (!result.ok) return failureResponse(c, result.error.reason);
		return c.json({ user: result.value });
	})
	.get("/:tenantId/organizations", async (c) => {
		const result = await buildApiUseCases(c.env.DB).organizationList({
			actor: c.get("actor"),
		});
		if (!result.ok) return failureResponse(c, result.error.reason);
		return c.json({ items: result.value, total: result.value.length });
	})
	.post("/:tenantId/organizations", async (c) => {
		const body = await readRequestBody(c.req.raw);
		const name = body && readOptionalString(body, "name");
		if (!name) return errorResponse(c, 400, "invalid_request");
		const result = await buildApiUseCases(c.env.DB).organizationCreate({
			actor: c.get("actor"),
			name,
		});
		if (!result.ok) return failureResponse(c, result.error.reason);
		return c.json({ organization: result.value }, 201);
	})
	.patch("/:tenantId/organizations/:organizationId", async (c) => {
		const body = await readRequestBody(c.req.raw);
		if (!body) return errorResponse(c, 400, "invalid_request");
		const result = await buildApiUseCases(c.env.DB).organizationUpdate({
			actor: c.get("actor"),
			organizationId: c.req.param("organizationId"),
			name:
				body.name === undefined ? undefined : readOptionalString(body, "name"),
			status:
				body.status === "active" || body.status === "suspended"
					? body.status
					: undefined,
		});
		if (!result.ok) return failureResponse(c, result.error.reason);
		return c.json({ organization: result.value });
	})
	.get("/:tenantId/roles", async (c) => {
		const result = await buildApiUseCases(c.env.DB).roleList({
			actor: c.get("actor"),
		});
		if (!result.ok) return failureResponse(c, result.error.reason);
		return c.json({ items: result.value, total: result.value.length });
	})
	.get("/:tenantId/roles/:roleId", async (c) => {
		const result = await buildApiUseCases(c.env.DB).roleGet({
			actor: c.get("actor"),
			roleId: c.req.param("roleId"),
		});
		if (!result.ok) return failureResponse(c, result.error.reason);
		return c.json(result.value);
	})
	.post("/:tenantId/roles", async (c) => {
		const body = await readRequestBody(c.req.raw);
		const name = body ? readOptionalString(body, "name") : undefined;
		const organizationIds =
			body?.organizationIds === undefined
				? []
				: readOptionalStringArray(body, "organizationIds");
		const rolePermissions =
			body?.permissions === undefined ? [] : permissions(body.permissions);
		if (name === undefined || !organizationIds || !rolePermissions)
			return errorResponse(c, 400, "invalid_request");
		const result = await buildApiUseCases(c.env.DB).roleCreate({
			actor: c.get("actor"),
			name,
			permissions: rolePermissions,
			organizationIds,
		});
		if (!result.ok) return failureResponse(c, result.error.reason);
		return c.json({ role: result.value }, 201);
	})
	.patch("/:tenantId/roles/:roleId", async (c) => {
		const body = await readRequestBody(c.req.raw);
		if (!body) return errorResponse(c, 400, "invalid_request");
		const result = await buildApiUseCases(c.env.DB).roleUpdate({
			actor: c.get("actor"),
			roleId: c.req.param("roleId"),
			name:
				body.name === undefined ? undefined : readOptionalString(body, "name"),
			permissions:
				body.permissions === undefined
					? undefined
					: permissions(body.permissions),
			organizationIds:
				body.organizationIds === undefined
					? undefined
					: readOptionalStringArray(body, "organizationIds"),
		});
		if (!result.ok) return failureResponse(c, result.error.reason);
		return c.json({ role: result.value });
	})
	.delete("/:tenantId/roles/:roleId", async (c) => {
		const result = await buildApiUseCases(c.env.DB).roleDelete({
			actor: c.get("actor"),
			roleId: c.req.param("roleId"),
		});
		if (!result.ok) return failureResponse(c, result.error.reason);
		return c.body(null, 204);
	})
	.post("/:tenantId/invitations/:invitationId/cancel", async (c) => {
		const result = await buildApiUseCases(c.env.DB).invitationCancel({
			actor: c.get("actor"),
			invitationId: c.req.param("invitationId"),
		});
		if (!result.ok) return failureResponse(c, result.error.reason);
		return c.json({
			invitation: {
				...result.value.invitation,
				state: "cancelled",
				roleId: result.value.assignment.roleId,
				organizationIds: result.value.assignment.organizationIds,
			},
		});
	})
	.post("/:tenantId/user-imports", async (c) => {
		const body = await readRequestBody(c.req.raw);
		const kind = body?.kind;
		const csv = body ? readOptionalString(body, "csv") : undefined;
		const roleId = body ? (readOptionalString(body, "roleId") ?? null) : null;
		const dryRun = body?.dryRun;
		if ((kind !== "users" && kind !== "organizations") || csv === undefined)
			return errorResponse(c, 400, "invalid_request");
		if (dryRun !== undefined && typeof dryRun !== "boolean")
			return errorResponse(c, 400, "invalid_request");
		const result = await buildApiUseCases(c.env.DB).userImportCreate({
			actor: c.get("actor"),
			kind,
			roleId,
			csvText: csv,
			dryRun,
		});
		if (!result.ok)
			return result.error.reason === "csv_invalid"
				? errorResponse(c, 422, "validation_failed", {
						reason: result.error.reason,
						rows: (result.error.rowErrors ?? []).map((row) => ({
							rowNumber: row.lineNumber,
							reason: row.reason,
						})),
					})
				: failureResponse(c, result.error.reason);
		if (dryRun) return c.json({ rowCount: result.value.rowCount });
		return c.json(
			{
				rowCount: result.value.rowCount,
				import: {
					...result.value.record,
					registeredCount: result.value.registeredCount,
				},
				invitations: (result.value.invitations ?? []).map((invitation) => ({
					id: invitation.invitationId,
					email: invitation.email,
					acceptUrl: `${new URL(c.req.url).origin}/invitations/accept?token=${encodeURIComponent(invitation.token)}`,
				})),
			},
			201,
		);
	});
