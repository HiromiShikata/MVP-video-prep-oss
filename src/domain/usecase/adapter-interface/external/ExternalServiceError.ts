export type ExternalServiceError = {
	reason: "service_failed" | "limit_reached" | "daily_limit_reached";
};
