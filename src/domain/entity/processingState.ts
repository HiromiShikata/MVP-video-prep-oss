import { type DomainResult, fail, succeed } from "../result";

export type ProcessingState =
	| { kind: "waiting" }
	| { kind: "processing"; queuedAt?: string }
	| { kind: "completed" }
	| { kind: "failed"; reason: string };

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
		return event.reason.trim() === ""
			? fail({ reason: "failure_reason_empty" })
			: succeed({ kind: "failed", reason: event.reason });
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
