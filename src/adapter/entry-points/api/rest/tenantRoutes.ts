import { Hono } from "hono";
import { sessionAuthentication } from "../middleware/sessionAuthentication";
import { tenantPermissionActor } from "../middleware/tenantPermissionActor";
import type { ApiEnvironment } from "../apiEnvironment";
import { buildApiUseCases } from "../apiUseCases";
import { errorResponse, failureResponse } from "./errorResponse";
import {
	readOptionalNumber,
	readOptionalString,
	readOptionalStringArray,
	readRequestBody,
} from "./requestBody";
import { acceptUrl, invitationView, tenantView } from "./serialize";

export const tenantRoutes = new Hono<ApiEnvironment>()
	.use("/:tenantId", sessionAuthentication, tenantPermissionActor)
	.use("/:tenantId/*", sessionAuthentication, tenantPermissionActor)
	.get("/", sessionAuthentication, async (c) => {
		const tenants = await buildApiUseCases(c.env.DB).tenantList(c.get("user"));
		const items = tenants.map(tenantView);
		return c.json({ items, total: items.length });
	})
	.post("/", sessionAuthentication, async (c) => {
		const body = await readRequestBody(c.req.raw);
		const name = body === null ? undefined : readOptionalString(body, "name");
		const sourceMediaRetentionDays =
			body === null
				? undefined
				: readOptionalNumber(body, "sourceMediaRetentionDays");
		const ownerEmail =
			body === null ? undefined : readOptionalString(body, "ownerEmail");
		if (
			name === undefined ||
			sourceMediaRetentionDays === undefined ||
			ownerEmail === undefined
		) {
			return errorResponse(c, 400, "invalid_request");
		}
		const result = await buildApiUseCases(c.env.DB).tenantCreate({
			requester: c.get("user"),
			name,
			sourceMediaRetentionDays,
			ownerEmail,
		});
		if (!result.ok) {
			return failureResponse(c, result.error.reason);
		}
		const { tenant, ownerInvitation, token } = result.value;
		return c.json(
			{
				tenant: tenantView(tenant),
				ownerInvitation: {
					...invitationView(ownerInvitation, "valid"),
					acceptUrl: acceptUrl(c.req.url, token),
				},
			},
			201,
		);
	})
	.get("/:tenantId", async (c) => {
		const result = await buildApiUseCases(c.env.DB).tenantGet(c.get("actor"));
		if (!result.ok) {
			return failureResponse(c, result.error.reason);
		}
		return c.json({ tenant: tenantView(result.value) });
	})
	.patch("/:tenantId", async (c) => {
		const body = await readRequestBody(c.req.raw);
		if (body === null) {
			return errorResponse(c, 400, "invalid_request");
		}
		const result = await buildApiUseCases(c.env.DB).tenantUpdate({
			actor: c.get("actor"),
			name: readOptionalString(body, "name"),
			sourceMediaRetentionDays: readOptionalNumber(
				body,
				"sourceMediaRetentionDays",
			),
		});
		if (!result.ok) {
			return failureResponse(c, result.error.reason);
		}
		return c.json({ tenant: tenantView(result.value) });
	})
	.get("/:tenantId/invitations", async (c) => {
		const result = await buildApiUseCases(c.env.DB).invitationList(
			c.get("actor"),
		);
		if (!result.ok) {
			return failureResponse(c, result.error.reason);
		}
		const items = result.value.map((item) =>
			invitationView(item.record, item.state),
		);
		return c.json({ items, total: items.length });
	})
	.post("/:tenantId/invitations", async (c) => {
		const body = await readRequestBody(c.req.raw);
		const email = body === null ? undefined : readOptionalString(body, "email");
		const roleId =
			body === null ? undefined : readOptionalString(body, "roleId");
		const organizationIds =
			body === null
				? undefined
				: readOptionalStringArray(body, "organizationIds");
		if (
			email === undefined ||
			roleId === undefined ||
			organizationIds === undefined
		) {
			return errorResponse(c, 400, "invalid_request");
		}
		const result = await buildApiUseCases(c.env.DB).invitationCreate({
			actor: c.get("actor"),
			email,
			roleId,
			organizationIds,
		});
		if (!result.ok) {
			return failureResponse(c, result.error.reason);
		}
		return c.json(
			{
				invitation: {
					...invitationView(result.value.record, "valid"),
					acceptUrl: acceptUrl(c.req.url, result.value.token),
				},
			},
			201,
		);
	});
