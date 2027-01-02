import { createMiddleware } from "hono/factory";
import type { ApiEnvironment } from "../apiEnvironment";
import { buildApiUseCases } from "../apiUseCases";
import { errorResponse } from "../rest/errorResponse";

export const tenantPermissionActor = createMiddleware<ApiEnvironment>(
	async (c, next) => {
		const tenantId = c.req.param("tenantId") ?? "";
		const result = await buildApiUseCases(c.env.DB).permissionActorGet({
			user: c.get("user"),
			tenantId,
		});
		if (!result.ok) {
			return errorResponse(c, 404, "not_found");
		}
		c.set("actor", result.value);
		await next();
	},
);
