import type { ApiListResponse } from "../../../../api/apiClient";
import { browserApiClient } from "../../../../api/browserApiClient";
import { useApiResource } from "../../../../api/useApiResource";
import type { InvitationDraft } from "../../domain/invitationListItem";
import type { InvitationListItem } from "../../domain/invitationListItem";

export type InvitationOption = {
	id: string;
	name: string;
};

/** The created invitation, which carries its link only in this response. */
export type CreatedInvitation = InvitationListItem & {
	acceptUrl: string;
};

const tenantPath = (tenantId: string): string =>
	`/api/tenants/${encodeURIComponent(tenantId)}`;

/** Loads `GET /api/tenants/{tenantId}/invitations`. */
export const useInvitations = (tenantId: string) =>
	useApiResource<ApiListResponse<InvitationListItem>>(
		`${tenantPath(tenantId)}/invitations`,
		"招待を読み込めませんでした。",
	);

/** Loads the roles that the invitation form and the table name. */
export const useRoleOptions = (tenantId: string) =>
	useApiResource<ApiListResponse<InvitationOption>>(
		`${tenantPath(tenantId)}/roles`,
		"ロールを読み込めませんでした。",
	);

/** Loads the organizations that the invitation form and the table name. */
export const useOrganizationOptions = (tenantId: string) =>
	useApiResource<ApiListResponse<InvitationOption>>(
		`${tenantPath(tenantId)}/organizations`,
		"組織を読み込めませんでした。",
	);

/** `POST /api/tenants/{tenantId}/invitations` creates an invitation and its link. */
export const createInvitation = (
	tenantId: string,
	draft: InvitationDraft,
): Promise<{ invitation: CreatedInvitation }> =>
	browserApiClient.request<{ invitation: CreatedInvitation }>({
		method: "POST",
		path: `${tenantPath(tenantId)}/invitations`,
		body: {
			email: draft.email.trim(),
			roleId: draft.roleId,
			organizationIds: draft.organizationIds,
		},
	});

/** `POST /api/tenants/{tenantId}/invitations/{id}/cancel` cancels an open invitation. */
export const cancelInvitation = (
	tenantId: string,
	invitationId: string,
): Promise<unknown> =>
	browserApiClient.request({
		method: "POST",
		path: `${tenantPath(tenantId)}/invitations/${encodeURIComponent(invitationId)}/cancel`,
	});
