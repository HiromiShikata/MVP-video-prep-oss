export type UseCaseError = {
	reason:
		| "not_found"
		| "forbidden"
		| "invalid_input"
		| "rights_not_confirmed"
		| "upload_not_started"
		| "upload_incomplete"
		| "upload_already_started"
		| "range_not_satisfiable"
		| "service_failed"
		| "limit_reached";
	detail?: string;
};
