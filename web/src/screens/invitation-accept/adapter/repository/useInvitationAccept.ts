import { browserApiClient } from "../../../../api/browserApiClient";
import type { SessionState } from "../../../../session/session";
import type { InvitationLookup } from "../../domain/invitationAccept";

/**
 * `POST /api/invitation-lookups` reads the tenant and the invited address
 * from a token; `POST /api/invitation-acceptances` sets the password and
 * signs the user in. The token is sent in the body, never in a log or URL.
 */
const invitationRepository = {
	lookupInvitation: async (token: string): Promise<InvitationLookup> => {
		// The worker answers with a flat `tenantName`; the screen reads `tenant.name`.
		const answer = await browserApiClient.request<{
			tenantName: string;
			email: string;
		}>({
			method: "POST",
			path: "/api/invitation-lookups",
			body: { token },
			expectUnauthenticated: true,
		});
		return { tenant: { name: answer.tenantName }, email: answer.email };
	},
	acceptInvitation: (
		token: string,
		name: string,
		password: string,
	): Promise<SessionState> =>
		browserApiClient.request<SessionState>({
			method: "POST",
			path: "/api/invitation-acceptances",
			// The Japanese UI sets the display language to "ja".
			body: { token, name, password, displayLanguage: "ja" },
			expectUnauthenticated: true,
		}),
};

/** The functions are stable across renders, so effects may depend on them. */
export const useInvitationAccept = () => invitationRepository;
