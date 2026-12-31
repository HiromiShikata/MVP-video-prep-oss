import {
	defaultRecordClient,
	tenantPath,
	type InvitationRecord,
	type RecordClient,
} from "../../../../api/tenantRecords";
import type { InvitationDraft } from "../../domain/invitationListItem";

/** The created invitation, which carries its link only in this response. */
export type CreatedInvitation = InvitationRecord & {
	acceptUrl: string;
};

/** `POST /api/tenants/{tenantId}/invitations` with `{email, roleId, organizationIds}`. */
export const createInvitation = (
	tenantId: string,
	draft: InvitationDraft,
	client: RecordClient = defaultRecordClient,
): Promise<{ invitation: CreatedInvitation }> =>
	client.request<{ invitation: CreatedInvitation }>({
		method: "POST",
		path: tenantPath(tenantId, "invitations"),
		body: {
			email: draft.email.trim(),
			roleId: draft.roleId,
			organizationIds: [...draft.organizationIds],
		},
	});
