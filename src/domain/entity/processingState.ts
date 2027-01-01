import { type DomainResult, fail, succeed } from "../result";

export type ProcessingStage = "transcript" | "candidates";
export type ProcessingFailureCode =
	| "stale"
	| "job_failed"
	| "usage_limit"
	| "service_failed"
	| "invalid_transcription"
	| "audio_incomplete"
	| "export_storage_failed"
	| "unknown";

export type ProcessingState =
	| { kind: "waiting" }
	| { kind: "processing"; queuedAt?: string; stage?: ProcessingStage }
	| { kind: "completed" }
	| {
			kind: "failed";
			reason: string;
			reasonCode?: ProcessingFailureCode;
			stage?: ProcessingStage;
	  };

/** True while the queue still works on the state, so a screen showing it reads it again. */
export const isProcessingActive = (state: ProcessingState): boolean =>
	state.kind === "waiting" || state.kind === "processing";

export type ProcessingEvent =
	| { type: "start" }
	| { type: "complete" }
	| { type: "fail"; reason: string; reasonCode?: ProcessingFailureCode }
	| { type: "retry" };

export type ProcessingTransitionError =
	| {
			reason: "invalid_transition";
			from: ProcessingState["kind"];
			event: ProcessingEvent["type"];
	  }
	| { reason: "failure_reason_empty" };

const failureCodeValues: readonly ProcessingFailureCode[] = [
	"stale",
	"job_failed",
	"usage_limit",
	"service_failed",
	"invalid_transcription",
	"audio_incomplete",
	"export_storage_failed",
	"unknown",
];

/** A stored state without a valid code keeps no code, so a legacy row is not given one. */
export const decodeProcessingState = (value: unknown): ProcessingState => {
	if (typeof value !== "object" || value === null) return { kind: "waiting" };
	const state = value as Record<string, unknown>;
	if (state.kind !== "failed") return value as ProcessingState;
	const { reasonCode: storedCode, ...rest } = state;
	const hasValidCode = failureCodeValues.includes(
		storedCode as ProcessingFailureCode,
	);
	return {
		...rest,
		kind: "failed",
		reason: typeof state.reason === "string" ? state.reason : "",
		...(hasValidCode
			? { reasonCode: storedCode as ProcessingFailureCode }
			: {}),
	} as ProcessingState;
};

export const transitionProcessingState = (
	state: ProcessingState,
	event: ProcessingEvent,
): DomainResult<ProcessingState, ProcessingTransitionError> => {
	if (state.kind === "waiting" && event.type === "start") {
		return succeed({ kind: "processing" });
	}
	if (state.kind === "processing" && event.type === "complete") {
		return succeed({ kind: "completed" });
	}
	if (state.kind === "processing" && event.type === "fail") {
		if (event.reason.trim() === "") {
			return fail({ reason: "failure_reason_empty" });
		}
		return succeed({
			kind: "failed",
			reason: event.reason,
			...(event.reasonCode === undefined
				? {}
				: { reasonCode: event.reasonCode }),
			...(state.stage === undefined ? {} : { stage: state.stage }),
		});
	}
	if (state.kind === "failed" && event.type === "retry") {
		return succeed({ kind: "waiting" });
	}
	return fail({
		reason: "invalid_transition",
		from: state.kind,
		event: event.type,
	});
};
