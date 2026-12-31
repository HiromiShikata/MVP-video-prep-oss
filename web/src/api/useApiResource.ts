import { useCallback, useEffect, useState } from "react";
import { ApiError } from "./apiClient";
import { browserApiClient } from "./browserApiClient";
import type { ResourceState } from "./resourceState";

const failureMessage = (error: unknown, fallback: string): string =>
	error instanceof ApiError && error.status === 0
		? "通信できませんでした。時間をおいて再度お試しください。"
		: fallback;

/** Loads a `GET` resource on mount, and again each time `reload` is called. */
export function useApiResource<T>(
	path: string,
	fallbackMessage: string,
): { state: ResourceState<T>; reload: () => void } {
	const [state, setState] = useState<ResourceState<T>>({ status: "loading" });

	const load = useCallback(() => {
		setState({ status: "loading" });
		browserApiClient.request<T>({ method: "GET", path }).then(
			(data) => setState({ status: "loaded", data }),
			(error: unknown) =>
				setState({
					status: "failed",
					message: failureMessage(error, fallbackMessage),
				}),
		);
	}, [path, fallbackMessage]);

	useEffect(() => {
		load();
	}, [load]);

	return { state, reload: load };
}
