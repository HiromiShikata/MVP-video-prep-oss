import { type DomainResult, fail, succeed } from "../result";

export type ProcessingStage = "transcript" | "candidates";

export type ProcessingState =
	| { kind: "waiting" }
	| { kind: "processing"; queuedAt?: string; stage?: ProcessingStage }
	| { kind: "completed" }
	| { kind: "failed"; reason: string; stage?: ProcessingStage };

/** True while the queue still works on the state, so a screen showing it reads it again. */
export const isProcessingActive = (state: ProcessingState): boolean =>
	state.kind === "waiting" || state.kind === "processing";

export type ProcessingEvent =
	| { type: "start" }
	| { type: "complete" }
	| { type: "fail"; reason: string }
	| { type: "retry" };

export type ProcessingTransitionError =
	| {
			reason: "invalid_transition";
			from: ProcessingState["kind"];
			event: ProcessingEvent["type"];
	  }
	| { reason: "failure_reason_empty" };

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
		return succeed(
			state.stage === undefined
				? { kind: "failed", reason: event.reason }
				: { kind: "failed", reason: event.reason, stage: state.stage },
		);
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
