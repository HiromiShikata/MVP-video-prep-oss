import { Hono } from "hono";
import { createApiApp } from "../adapter/entry-points/api/app";
import { clipRoutes } from "../adapter/entry-points/api/clipRoutes";
import { contentRoutes } from "../adapter/entry-points/api/contentRoutes";
import { sessionAuthentication } from "../adapter/entry-points/api/middleware/sessionAuthentication";
import { tenantPermissionActor } from "../adapter/entry-points/api/middleware/tenantPermissionActor";
import { PRODUCT_NAME } from "../domain/product";
import type { ClipJobMessage } from "../domain/usecase/clip/ClipJobMessage";
import { continueTranscription } from "../domain/usecase/clip/continueTranscription";
import { deleteExpiredSourceMedia } from "../domain/usecase/clip/deleteExpiredSourceMedia";
import { createClipDependencies } from "./clipDependencies";
import type { WorkerEnv } from "./env";

export const app = new Hono<{ Bindings: WorkerEnv }>();

app.get("/api/health", (c) => c.json({ product: PRODUCT_NAME, status: "ok" }));
app.route("/api", createApiApp());
app.use("/api/tenants/:tenantId", sessionAuthentication, tenantPermissionActor);
app.use(
	"/api/tenants/:tenantId/*",
	sessionAuthentication,
	tenantPermissionActor,
);
app.route("/api/tenants/:tenantId", contentRoutes);
app.route("/api/tenants/:tenantId", clipRoutes);

export const handleClipJobBatch = async (
	batch: MessageBatch<ClipJobMessage>,
	env: WorkerEnv,
): Promise<void> => {
	for (const message of batch.messages) {
		try {
			await continueTranscription(createClipDependencies(env), message.body);
			message.ack();
		} catch {
			message.retry();
		}
	}
};

export const handleRetentionSchedule = async (
	env: WorkerEnv,
	now: string,
): Promise<void> => {
	const result = await deleteExpiredSourceMedia(createClipDependencies(env), {
		now,
	});
	if (!result.ok) {
		throw new Error(
			`Retention deletion failed for ${result.error.errors.length} source media`,
		);
	}
};

export default {
	fetch: app.fetch,
	queue: (batch: MessageBatch<ClipJobMessage>, env: WorkerEnv) =>
		handleClipJobBatch(batch, env),
	scheduled: (
		_controller: ScheduledController,
		env: WorkerEnv,
		ctx: ExecutionContext,
	) => ctx.waitUntil(handleRetentionSchedule(env, new Date().toISOString())),
} satisfies ExportedHandler<WorkerEnv, ClipJobMessage>;
