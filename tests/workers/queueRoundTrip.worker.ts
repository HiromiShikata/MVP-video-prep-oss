import { Hono } from "hono";
import type { PermissionActor } from "../../src/domain/entity/permissionDecision";
import type { ClipJobMessage } from "../../src/domain/usecase/clip/ClipJobMessage";
import { fullClipActor } from "../support/clipTestDoubles";
import { handleClipJobBatch } from "../../src/worker/index";
import type { WorkerEnv } from "../../src/worker/env";
import { clipRoutes } from "../../src/adapter/entry-points/api/clipRoutes";
import {
	CLIP_CANDIDATE_MODEL,
	TRANSCRIPTION_MODEL,
} from "../../src/adapter/external/workersAi/workersAiModels";

const fakeAi = {
	run: async (model: string) => {
		if (model === TRANSCRIPTION_MODEL) {
			return {
				text: "hello there",
				segments: [{ start: 0, end: 2, text: "hello there" }],
			};
		}
		if (model === CLIP_CANDIDATE_MODEL) {
			return {
				response: JSON.stringify({
					candidates: [
						{
							startSeconds: 0.5,
							endSeconds: 20,
							title: "Opening",
							reason: "Clear start",
						},
					],
				}),
			};
		}
		throw new Error(`unexpected model ${model}`);
	},
};

const withFakeAi = (env: WorkerEnv): WorkerEnv => ({
	...env,
	AI: fakeAi as unknown as Ai,
});

const host = new Hono<{
	Bindings: WorkerEnv;
	Variables: { actor: PermissionActor | undefined };
}>();
host.use(async (c, next) => {
	c.set("actor", fullClipActor());
	return next();
});
host.route("/api/tenants/:tenantId", clipRoutes);
host.post("/__test/sql", async (c) => {
	const body = (await c.req.json()) as { statements: string[] };
	for (const statement of body.statements) {
		await c.env.DB.prepare(statement).run();
	}
	return c.json({ ran: body.statements.length });
});

export default {
	fetch: (request: Request, env: WorkerEnv, ctx: ExecutionContext) =>
		host.fetch(request, withFakeAi(env), ctx),
	queue: (batch: MessageBatch<ClipJobMessage>, env: WorkerEnv) =>
		handleClipJobBatch(batch, withFakeAi(env)),
} satisfies ExportedHandler<WorkerEnv, ClipJobMessage>;
