import { ApiError } from "./apiClient";

export const mutationFailureMessage = (
	error: unknown,
	fallback: string,
): string =>
	error instanceof ApiError && error.status === 0
		? "通信できませんでした。時間をおいて再度お試しください。"
		: fallback;
