import { useCallback, useEffect, useState } from "react";
import { ApiError } from "../api/apiClient";
import {
	browserApiClient,
	UNAUTHORIZED_EVENT_NAME,
} from "../api/browserApiClient";
import type { SessionState } from "./session";
import type { SessionLoadState } from "./sessionLoadState";

export type SessionController = {
	state: SessionLoadState;
	refresh: () => void;
	setSession: (session: SessionState) => void;
	signOut: () => Promise<void>;
};

const messageFor = (error: unknown): string =>
	error instanceof ApiError && error.status === 0
		? "通信できませんでした。時間をおいて再度お試しください。"
		: "セッションを確認できませんでした。";

/** Loads the signed-in session and keeps it current for the whole app. */
export function useSession(): SessionController {
	const [state, setState] = useState<SessionLoadState>({ status: "loading" });

	/** Re-reads the session in place, so the current screen stays mounted. */
	const refresh = useCallback(() => {
		browserApiClient
			.request<SessionState>({
				method: "GET",
				path: "/api/session",
				expectUnauthenticated: true,
			})
			.then(
				(session) => setState({ status: "signedIn", session }),
				(error: unknown) => {
					if (error instanceof ApiError && error.status === 401) {
						setState({ status: "signedOut" });
						return;
					}
					setState({ status: "failed", message: messageFor(error) });
				},
			);
	}, []);

	useEffect(() => {
		refresh();
	}, [refresh]);

	useEffect(() => {
		const handleUnauthorized = () => setState({ status: "signedOut" });
		window.addEventListener(UNAUTHORIZED_EVENT_NAME, handleUnauthorized);
		return () =>
			window.removeEventListener(UNAUTHORIZED_EVENT_NAME, handleUnauthorized);
	}, []);

	const setSession = useCallback((session: SessionState) => {
		setState({ status: "signedIn", session });
	}, []);

	const signOut = useCallback(async () => {
		try {
			await browserApiClient.request<void>({
				method: "DELETE",
				path: "/api/session",
				expectUnauthenticated: true,
			});
		} finally {
			setState({ status: "signedOut" });
		}
	}, []);

	return { state, refresh, setSession, signOut };
}
