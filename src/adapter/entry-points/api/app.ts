import { Hono } from "hono";
import { originCheck } from "./middleware/originCheck";
import type { ApiEnvironment } from "./apiEnvironment";
import { invitationRoutes } from "./rest/invitationRoutes";
import { profileRoutes } from "./rest/profileRoutes";
import { sessionRoutes } from "./rest/sessionRoutes";
import { tenantRoutes } from "./rest/tenantRoutes";
import { tenantManagementRoutes } from "./rest/tenantManagementRoutes";

export const createApiApp = () =>
	new Hono<ApiEnvironment>()
		.use("*", originCheck)
		.route("/", sessionRoutes)
		.route("/", profileRoutes)
		.route("/tenants", tenantRoutes)
		.route("/tenants", tenantManagementRoutes)
		.route("/", invitationRoutes);
// Tenant-scoped modules for style guides, source media and clips are mounted here, under /tenants, after the identity routes.
