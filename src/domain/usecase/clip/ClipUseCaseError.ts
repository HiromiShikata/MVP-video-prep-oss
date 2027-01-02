export type ClipUseCaseError = {
	reason:
		| "not_found"
		| "forbidden"
		| "invalid_input"
		| "audio_incomplete"
		| "not_processable"
		| "candidate_not_adopted"
		| "subtitle_lines_missing"
		| "already_in_status"
		| "already_running"
		| "candidates_exist"
		| "style_guide_missing"
		| "service_failed"
		| "limit_reached"
		| "daily_limit_reached"
		| "subtitle_lines_missing";
	detail?: string;
};
