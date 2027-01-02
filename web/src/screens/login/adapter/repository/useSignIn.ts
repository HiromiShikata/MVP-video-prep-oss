import { browserApiClient } from "../../../../api/browserApiClient";
import type { SessionState } from "../../../../session/session";

export const useSignIn = () => ({
	signIn: (email: string, password: string): Promise<SessionState> =>
		browserApiClient.request<SessionState>({
			method: "POST",
			path: "/api/session",
			body: { email, password },
			expectUnauthenticated: true,
		}),
});
