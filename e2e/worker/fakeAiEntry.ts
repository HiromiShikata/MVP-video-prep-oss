// Test-only worker entry. It runs the real worker with a fake Workers AI
// binding, so the local end-to-end run needs no AI account. The answers have
// the shapes the adapters parse; they are fixed, not generated from the video.
import worker from "../../src/worker/index";
import type { WorkerEnv } from "../../src/worker/env";

// The capture sets STYLECUT_FAKE_AI_ANSWERS to the JSON of its content, so the
// transcript and the clip candidates it shows are the content's own.
type FakeAiAnswers = {
	segments?: { start: number; end: number; text: string }[];
	chunks?: { start: number; end: number; text: string }[][];
	candidates: {
		startSeconds: number;
		endSeconds: number;
		title: string;
		reason: string;
	}[];
};

const neutralAnswers: FakeAiAnswers = {
	segments: [
		{ start: 0, end: 4, text: "Example line one" },
		{ start: 4, end: 9, text: "Example line two" },
		{ start: 9, end: 15, text: "Example line three" },
	],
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
};

// The worker transcribes the chunks of one source in order, so the n-th call
// of the transcription model gets the n-th chunk of the answers.
let transcriptionCalls = 0;

const answersOf = (env: WorkerEnv): FakeAiAnswers => {
	const configured = (env as { STYLECUT_FAKE_AI_ANSWERS?: string })
		.STYLECUT_FAKE_AI_ANSWERS;
	return configured === undefined
		? neutralAnswers
		: (JSON.parse(configured) as FakeAiAnswers);
};

const fakeAi = (env: WorkerEnv) => ({
	run: async (model: string, _input: Record<string, unknown>) => {
		const answers = answersOf(env);
		if (model.includes("whisper")) {
			if (answers.chunks !== undefined) {
				const chunk = answers.chunks[transcriptionCalls] ?? [];
				transcriptionCalls += 1;
				return { segments: chunk };
			}
			return { segments: answers.segments };
		}
		if (model.includes("llama")) {
			return { response: { candidates: answers.candidates } };
		}
		if (model.includes("moondream")) {
			return { answer: "bottom" };
		}
		throw new Error(`Unexpected model in the test configuration: ${model}`);
	},
});

const withFakeAi = (env: WorkerEnv): WorkerEnv => ({
	...env,
	AI: fakeAi(env) as unknown as WorkerEnv["AI"],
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
