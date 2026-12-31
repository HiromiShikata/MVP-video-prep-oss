export type ClipUseCaseError = {
	reason:
		| "not_found"
		| "forbidden"
		| "invalid_input"
		| "audio_incomplete"
		| "not_processable"
		| "candidate_not_adopted"
		| "already_in_status"
		| "service_failed"
		| "limit_reached";
	detail?: string;
};
