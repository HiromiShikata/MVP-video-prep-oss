import { useCallback, useEffect, useState } from "react";
import { ApiError } from "./apiClient";
import { browserApiClient } from "./browserApiClient";
import type { ResourceState } from "./resourceState";
import {
	RESOURCE_POLL_INTERVAL_MS,
	type ResourcePolling,
	shouldPollResource,
} from "./resourcePolling";

const failureMessage = (error: unknown, fallback: string): string =>
	error instanceof ApiError && error.status === 0
		? "通信できませんでした。時間をおいて再度お試しください。"
		: fallback;

/**
 * Loads a `GET` resource on mount, and again each time `reload` is called.
 * With `polling`, it also reads the resource again every five seconds while
 * `pollWhile` holds; a failed read or a finished state stops the reads.
 */
export function useApiResource<T>(
	path: string,
	fallbackMessage: string,
	polling?: ResourcePolling<T>,
): { state: ResourceState<T>; reload: () => void } {
	const [state, setState] = useState<ResourceState<T>>({ status: "loading" });

	const fetchAndSet = useCallback(
		(showLoading: boolean) => {
			if (showLoading) {
				setState({ status: "loading" });
			}
			browserApiClient.request<T>({ method: "GET", path }).then(
				(data) => setState({ status: "loaded", data }),
				(error: unknown) =>
					setState({
						status: "failed",
						message: failureMessage(error, fallbackMessage),
					}),
			);
		},
		[path, fallbackMessage],
	);

	const reload = useCallback(() => fetchAndSet(true), [fetchAndSet]);

	useEffect(() => {
		fetchAndSet(true);
	}, [fetchAndSet]);

	const shouldPoll = shouldPollResource(state, polling);

	useEffect(() => {
		// A read that finished while still processing schedules the next read.
		if (!shouldPoll || state.status !== "loaded") {
			return;
		}
		const timer = setTimeout(
			() => fetchAndSet(false),
			RESOURCE_POLL_INTERVAL_MS,
		);
		return () => clearTimeout(timer);
	}, [shouldPoll, state, fetchAndSet]);

	return { state, reload };
}
