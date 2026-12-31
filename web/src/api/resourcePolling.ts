import type { ResourceState } from "./resourceState";

/** How long a screen waits before it reads a resource that is still being processed. */
export const RESOURCE_POLL_INTERVAL_MS = 5000;

export type ResourcePolling<T> = {
	/** True while the loaded data is still being processed, so the resource is read again. */
	pollWhile: (data: T) => boolean;
};

/** True only for loaded data that `pollWhile` still holds for; loading and failed states never poll. */
export const shouldPollResource = <T>(
	state: ResourceState<T>,
	polling: ResourcePolling<T> | undefined,
): boolean =>
	state.status === "loaded" && (polling?.pollWhile(state.data) ?? false);
