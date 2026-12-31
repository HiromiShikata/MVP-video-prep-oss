export type UseCaseError = {
	reason:
		| "not_found"
		| "forbidden"
		| "invalid_input"
		| "rights_not_confirmed"
		| "upload_not_started"
		| "upload_incomplete"
		| "service_failed"
		| "limit_reached";
	detail?: string;
};
