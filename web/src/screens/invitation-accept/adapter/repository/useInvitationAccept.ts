import { browserApiClient } from "../../../../api/browserApiClient";
import type { SessionState } from "../../../../session/session";
import type { InvitationLookup } from "../../domain/invitationAccept";

const invitationRepository = {
	lookupInvitation: async (token: string): Promise<InvitationLookup> => {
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
			body: { token, name, password, displayLanguage: "ja" },
			expectUnauthenticated: true,
		}),
};

export const useInvitationAccept = () => invitationRepository;
