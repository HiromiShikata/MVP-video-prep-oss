import type {
	ProcessingFailureCode,
	ProcessingState,
} from "../../entity/processingState";
import { transitionProcessingState } from "../../entity/processingState";
import type { ExternalServiceError } from "../adapter-interface/external/ExternalServiceError";

export const externalFailureReason = (error: ExternalServiceError): string => {
	if (error.reason === "daily_limit_reached")
		return "Today's AI transcription limit is reached. The limit resets at 00:00 UTC, so run it again tomorrow.";
	if (error.reason === "limit_reached")
		return "AI usage limit reached (HTTP 429 or code 3036). Run it again later.";
	return "AI service failed. Run it again.";
};

export const externalFailureCode = (
	error: ExternalServiceError,
): ProcessingFailureCode =>
	error.reason === "limit_reached" ? "usage_limit" : "service_failed";

export const failedProcessingState = (
	state: ProcessingState,
	reason: string,
	code: ProcessingFailureCode = "job_failed",
): ProcessingState => {
	const next = transitionProcessingState(state, {
		type: "fail",
		reason,
		reasonCode: code,
	});
	return next.ok ? next.value : state;
};
