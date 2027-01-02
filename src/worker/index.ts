import { Hono } from "hono";
import { clipRoutes } from "../adapter/entry-points/api/clipRoutes";
import {
	type ContentAiPorts,
	createContentRoutes,
} from "../adapter/entry-points/api/contentRoutes";
import { createApiApp } from "../adapter/entry-points/api/app";
import { securityHeaders } from "../adapter/entry-points/api/middleware/securityHeaders";
import { sessionAuthentication } from "../adapter/entry-points/api/middleware/sessionAuthentication";
import { tenantPermissionActor } from "../adapter/entry-points/api/middleware/tenantPermissionActor";
import { PRODUCT_NAME } from "../domain/product";
import type { ClipJobMessage } from "../domain/usecase/clip/ClipJobMessage";
import { continueTranscription } from "../domain/usecase/clip/continueTranscription";
import { deleteExpiredSourceMedia } from "../domain/usecase/clip/deleteExpiredSourceMedia";
import { failClipJob } from "../domain/usecase/clip/failClipJob";
import { failStaleProcessing } from "../domain/usecase/clip/staleProcessing";
import {
	createClipDependencies,
	createContentAiPorts,
} from "./clipDependencies";
import type { WorkerEnv } from "./env";
import { CLIP_QUEUE_MAX_RETRIES } from "./clipQueueRetries";

export const app = new Hono<{ Bindings: WorkerEnv }>();

app.use("/api/*", securityHeaders);
app.get("/api/health", (c) => c.json({ product: PRODUCT_NAME, status: "ok" }));
app.route("/api", createApiApp());
app.use("/api/tenants/:tenantId", sessionAuthentication, tenantPermissionActor);
app.use(
	"/api/tenants/:tenantId/*",
	sessionAuthentication,
	tenantPermissionActor,
);

const contentAiPorts: ContentAiPorts = {
	imageReader: null,
	transcriptionService: null,
};
const installContentAiPorts = (env: WorkerEnv): void => {
	if (contentAiPorts.imageReader !== null) {
		return;
	}
	const ports = createContentAiPorts(env);
	contentAiPorts.imageReader = ports.imageReader;
	contentAiPorts.transcriptionService = ports.transcriptionService;
};

app.use("*", async (c, next) => {
	if (c.env?.DB && c.env?.AI) {
		installContentAiPorts(c.env);
	}
	await next();
});
app.route("/api/tenants/:tenantId", createContentRoutes(contentAiPorts));
app.route("/api/tenants/:tenantId", clipRoutes);
app.notFound((c) =>
	c.req.path.startsWith("/api/tenants/")
		? c.json({ error: { code: "not_found" } }, 404)
		: c.text("404 Not Found", 404),
);

type ClipDependencies = ReturnType<typeof createClipDependencies>;

export const handleClipJobBatch = async (
	batch: MessageBatch<ClipJobMessage>,
	env: WorkerEnv,
	makeDependencies: (
		env: WorkerEnv,
	) => ClipDependencies = createClipDependencies,
): Promise<void> => {
	for (const message of batch.messages) {
		try {
			await continueTranscription(makeDependencies(env), message.body);
			message.ack();
		} catch (error) {
			console.error("clip job step failed", {
				kind: message.body.kind,
				sourceMediaId: message.body.sourceMediaId,
				attempts: message.attempts,
				error: error instanceof Error ? error.message : String(error),
			});
			if (message.attempts <= CLIP_QUEUE_MAX_RETRIES) {
				message.retry();
				continue;
			}
			try {
				await failClipJob(makeDependencies(env), {
					tenantId: message.body.tenantId,
					sourceMediaId: message.body.sourceMediaId,
				});
				message.ack();
			} catch {
				console.error("clip job failure could not be recorded", {
					sourceMediaId: message.body.sourceMediaId,
				});
				message.retry();
			}
		}
	}
};

export const handleRetentionSchedule = async (
	env: WorkerEnv,
	now: string,
): Promise<void> => {
	if (env.RETENTION_DELETION_ENABLED !== "true") {
		return;
	}
	const result = await deleteExpiredSourceMedia(createClipDependencies(env), {
		now,
	});
	if (!result.ok) {
		throw new Error(
			`Retention deletion failed for ${result.error.errors.length} source media`,
		);
	}
};

export const handleDailySchedules = async (
	env: WorkerEnv,
	now: string,
): Promise<void> => {
	const deps = createClipDependencies(env);
	const results = await Promise.allSettled([
		failStaleProcessing(
			{ sourceMedia: deps.sourceMedia, stale: deps.stale },
			{ now },
		),
		handleRetentionSchedule(env, now),
	]);
	const failures = results.flatMap((result) =>
		result.status === "rejected" ? [result.reason] : [],
	);
	if (failures.length > 0) {
		throw new AggregateError(failures, "Daily clip schedule failed");
	}
};

export default Object.assign(app, {
	queue: (batch: MessageBatch<ClipJobMessage>, env: WorkerEnv) =>
		handleClipJobBatch(batch, env),
	scheduled: (
		_controller: ScheduledController,
		env: WorkerEnv,
		ctx: ExecutionContext,
	) => ctx.waitUntil(handleDailySchedules(env, new Date().toISOString())),
});
