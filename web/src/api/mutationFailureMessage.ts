import { ApiError } from "./apiClient";

/** The message a screen shows when a change request fails. */
export const mutationFailureMessage = (
	error: unknown,
	fallback: string,
): string =>
	error instanceof ApiError && error.status === 0
		? "通信できませんでした。時間をおいて再度お試しください。"
		: fallback;
