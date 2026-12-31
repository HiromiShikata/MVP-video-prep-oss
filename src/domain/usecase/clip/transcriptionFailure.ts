import type { ProcessingState } from "../../entity/processingState";
import { transitionProcessingState } from "../../entity/processingState";
import type { ExternalServiceError } from "../adapter-interface/external/ExternalServiceError";

export const externalFailureReason = (error: ExternalServiceError): string =>
	error.reason === "limit_reached"
		? "AI usage limit reached (HTTP 429 or code 3036). Run it again later."
		: "AI service failed. Run it again.";

export const failedProcessingState = (
	state: ProcessingState,
	reason: string,
): ProcessingState => {
	const next = transitionProcessingState(state, { type: "fail", reason });
	return next.ok ? next.value : state;
};
