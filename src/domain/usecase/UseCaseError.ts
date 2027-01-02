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
		| "limit_reached"
		| "part_number_out_of_range"
		| "part_too_large"
		| "total_too_large"
		| "too_many_sign_in_attempts"
		| "daily_limit_reached";
	detail?: string;
};
