import type { ApiListResponse } from "../../../../api/apiClient";
import { browserApiClient } from "../../../../api/browserApiClient";
import { useApiResource } from "../../../../api/useApiResource";
import type { InvitationDraft } from "../../domain/invitationListItem";
import type { InvitationListItem } from "../../domain/invitationListItem";

export type InvitationOption = {
	id: string;
	name: string;
};

export type CreatedInvitation = InvitationListItem & {
	acceptUrl: string;
};

const tenantPath = (tenantId: string): string =>
	`/api/tenants/${encodeURIComponent(tenantId)}`;

export const useInvitations = (tenantId: string) =>
	useApiResource<ApiListResponse<InvitationListItem>>(
		`${tenantPath(tenantId)}/invitations`,
		"招待を読み込めませんでした。",
	);

export const useRoleOptions = (tenantId: string) =>
	useApiResource<ApiListResponse<InvitationOption>>(
		`${tenantPath(tenantId)}/roles`,
		"ロールを読み込めませんでした。",
	);

export const useOrganizationOptions = (tenantId: string) =>
	useApiResource<ApiListResponse<InvitationOption>>(
		`${tenantPath(tenantId)}/organizations`,
		"組織を読み込めませんでした。",
	);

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

export const cancelInvitation = (
	tenantId: string,
	invitationId: string,
): Promise<unknown> =>
	browserApiClient.request({
		method: "POST",
		path: `${tenantPath(tenantId)}/invitations/${encodeURIComponent(invitationId)}/cancel`,
	});
