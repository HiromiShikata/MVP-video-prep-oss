// Test-only worker entry. It runs the real worker with a fake Workers AI
// binding, so the local end-to-end run needs no AI account. The answers have
// the shapes the adapters parse; they are fixed, not generated from the video.
import worker from "../../src/worker/index";
import type { WorkerEnv } from "../../src/worker/env";

const fakeAi = {
	run: async (model: string, _input: Record<string, unknown>) => {
		if (model.includes("whisper")) {
			return {
				segments: [
					{ start: 0, end: 4, text: "Example line one" },
					{ start: 4, end: 9, text: "Example line two" },
					{ start: 9, end: 15, text: "Example line three" },
				],
			};
		}
		if (model.includes("llama")) {
			return {
				response: {
					candidates: [
						{
							startSeconds: 2,
							endSeconds: 12,
							title: "Example clip",
							reason: "Example reason",
						},
						{
							startSeconds: 4,
							endSeconds: 14,
							title: "Example clip two",
							reason: "Example reason two",
						},
						{
							startSeconds: 6,
							endSeconds: 16,
							title: "Example clip three",
							reason: "Example reason three",
						},
					],
				},
			};
		}
		if (model.includes("moondream")) {
			return { answer: "bottom" };
		}
		throw new Error(`Unexpected model in the test configuration: ${model}`);
	},
};

const withFakeAi = (env: WorkerEnv): WorkerEnv => ({
	...env,
	AI: fakeAi as unknown as WorkerEnv["AI"],
});

export default {
	fetch: (request: Request, env: WorkerEnv, ctx: ExecutionContext) =>
		worker.fetch(request, withFakeAi(env), ctx),
	queue: (batch: MessageBatch<never>, env: WorkerEnv) =>
		worker.queue(batch, withFakeAi(env)),
	scheduled: (
		controller: ScheduledController,
		env: WorkerEnv,
		ctx: ExecutionContext,
	) => worker.scheduled(controller, withFakeAi(env), ctx),
};
