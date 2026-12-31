import { Hono } from "hono";
import { createApiApp } from "../adapter/entry-points/api/app";
import { contentRoutes } from "../adapter/entry-points/api/contentRoutes";
import { sessionAuthentication } from "../adapter/entry-points/api/middleware/sessionAuthentication";
import { tenantPermissionActor } from "../adapter/entry-points/api/middleware/tenantPermissionActor";
import { PRODUCT_NAME } from "../domain/product";
import type { Env } from "./env";

export const app = new Hono<{ Bindings: Env }>();

app.get("/api/health", (c) => c.json({ product: PRODUCT_NAME, status: "ok" }));
app.route("/api", createApiApp());
app.use("/api/tenants/:tenantId", sessionAuthentication, tenantPermissionActor);
app.use(
	"/api/tenants/:tenantId/*",
	sessionAuthentication,
	tenantPermissionActor,
);
app.route("/api/tenants/:tenantId", contentRoutes);

export default app;
