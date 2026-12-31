import { browserApiClient } from "../../../../api/browserApiClient";
import type { SessionState } from "../../../../session/session";
import type { InvitationLookup } from "../../domain/invitationAccept";

/**
 * `POST /api/invitation-lookups` reads the tenant and the invited address
 * from a token; `POST /api/invitation-acceptances` sets the password and
 * signs the user in. The token is sent in the body, never in a log or URL.
 */
const invitationRepository = {
	lookupInvitation: (token: string): Promise<InvitationLookup> =>
		browserApiClient.request<InvitationLookup>({
			method: "POST",
			path: "/api/invitation-lookups",
			body: { token },
			expectUnauthenticated: true,
		}),
	acceptInvitation: (
		token: string,
		name: string,
		password: string,
	): Promise<SessionState> =>
		browserApiClient.request<SessionState>({
			method: "POST",
			path: "/api/invitation-acceptances",
			body: { token, name, password },
			expectUnauthenticated: true,
		}),
};

/** The functions are stable across renders, so effects may depend on them. */
export const useInvitationAccept = () => invitationRepository;
