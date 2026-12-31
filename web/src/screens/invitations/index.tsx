import { useState } from "react";
import { ApiError } from "../../api/apiClient";
import type { ResourceState } from "../../api/resourceState";
import {
	useInvitationRecords,
	useOrganizationRecords,
	useRoleRecords,
	type InvitationRecord,
} from "../../api/tenantRecords";
import { ForbiddenState } from "../../components/ui/ForbiddenState";
import { EMPTY_CELL_LABEL, listCellText } from "../../format/listCell";
import { namesOfIds, toggleSelectedId } from "../../format/selection";
import { routePaths } from "../../routing/routes";
import { canOperate, type SessionState } from "../../session/session";
import { formatInvitationExpiry } from "../tenant-create/domain/tenantCreateInput";
import {
	hasInvitationDraftErrors,
	invitationStateBadge,
	NO_INVITATION_DRAFT_ERRORS,
	validateInvitationDraft,
	type InvitationDraft,
	type InvitationDraftErrors,
} from "./domain/invitationListItem";
import {
	InvitationListView,
	type InvitationLinkView,
	type InvitationOptionView,
	type InvitationRowView,
} from "./adapter/presentation/InvitationListView";
import { createInvitation } from "./adapter/repository/useInvitations";

export type InvitationsScreenProps = {
	tenantId: string;
	session: SessionState;
};

const EMPTY_DRAFT: InvitationDraft = {
	email: "",
	roleId: "",
	organizationIds: [],
};

const rowsOf = (
	items: ReadonlyArray<InvitationRecord>,
	roleNames: ReadonlyArray<{ id: string; name: string }>,
	organizationNames: ReadonlyArray<{ id: string; name: string }>,
): ReadonlyArray<InvitationRowView> =>
	items.map((item) => {
		const badge = invitationStateBadge(item.state);
		const roleName =
			namesOfIds([item.roleId], roleNames)[0] ?? EMPTY_CELL_LABEL;
		return {
			id: item.id,
			email: item.email,
			organizationNames: listCellText(
				namesOfIds(item.organizationIds, organizationNames),
			),
			roleName,
			badgeTone: badge.tone,
			badgeLabel: badge.label,
			expiresLabel: formatInvitationExpiry(item.expiresAt),
		};
	});

const saveFailureMessage = (error: unknown): string =>
	error instanceof ApiError && error.status === 0
		? "通信できませんでした。時間をおいて再度お試しください。"
		: "招待を作成できませんでした。入力内容を確認して再度お試しください。";

export function InvitationsScreen({
	tenantId,
	session,
}: InvitationsScreenProps) {
	if (!canOperate(session, "user_invitation", "view")) {
		return <ForbiddenState title="この画面を見る権限がありません" />;
	}
	return <InvitationsLoaded tenantId={tenantId} session={session} />;
}

function InvitationsLoaded({ tenantId, session }: InvitationsScreenProps) {
	const invitations = useInvitationRecords(tenantId);
	const roles = useRoleRecords(tenantId);
	const organizations = useOrganizationRecords(tenantId);
	const roleList =
		roles.state.status === "loaded" ? roles.state.data.items : [];
	const organizationList =
		organizations.state.status === "loaded"
			? organizations.state.data.items
			: [];

	const [isCreateOpen, setIsCreateOpen] = useState(false);
	const [draft, setDraft] = useState<InvitationDraft>(EMPTY_DRAFT);
	const [draftErrors, setDraftErrors] = useState<InvitationDraftErrors>(
		NO_INVITATION_DRAFT_ERRORS,
	);
	const [isSaving, setIsSaving] = useState(false);
	const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);
	const [link, setLink] = useState<InvitationLinkView | null>(null);
	const [actionErrorMessage, setActionErrorMessage] = useState<string | null>(
		null,
	);

	const reload = () => {
		invitations.reload();
		roles.reload();
		organizations.reload();
	};

	const state: ResourceState<ReadonlyArray<InvitationRowView>> =
		invitations.state.status === "loaded"
			? {
					status: "loaded",
					data: rowsOf(
						invitations.state.data.items,
						roleList,
						organizationList,
					),
				}
			: invitations.state.status === "loading"
				? { status: "loading" }
				: { status: "failed", message: invitations.state.message };

	const save = () => {
		const errors = validateInvitationDraft(draft);
		setDraftErrors(errors);
		if (hasInvitationDraftErrors(errors)) {
			return;
		}
		setIsSaving(true);
		setSaveErrorMessage(null);
		createInvitation(tenantId, draft).then(
			(response) => {
				setIsSaving(false);
				setIsCreateOpen(false);
				setDraft(EMPTY_DRAFT);
				setDraftErrors(NO_INVITATION_DRAFT_ERRORS);
				setLink({
					url: response.invitation.acceptUrl,
					expiresLabel: formatInvitationExpiry(response.invitation.expiresAt),
				});
				invitations.reload();
			},
			(error: unknown) => {
				setIsSaving(false);
				setSaveErrorMessage(saveFailureMessage(error));
			},
		);
	};

	const copyLink = () => {
		if (link === null) {
			return;
		}
		const writing =
			navigator.clipboard === undefined
				? Promise.reject(new Error("clipboard is unavailable"))
				: navigator.clipboard.writeText(link.url);
		writing.catch(() =>
			setActionErrorMessage(
				"リンクをコピーできませんでした。URL を選んでコピーしてください。",
			),
		);
	};

	const roleSelectOptions: ReadonlyArray<InvitationOptionView> = roleList.map(
		(role) => ({ value: role.id, label: role.name }),
	);

	return (
		<InvitationListView
			state={state}
			usersHref={routePaths.tenantSection(tenantId, "users")}
			canInvite={canOperate(session, "user_invitation", "invite")}
			actionErrorMessage={actionErrorMessage}
			create={{
				isOpen: isCreateOpen,
				draft,
				errors: draftErrors,
				roleOptions: roleSelectOptions,
				organizations: organizationList,
				isSaving,
				saveErrorMessage,
				onChangeEmail: (value) =>
					setDraft((current) => ({ ...current, email: value })),
				onChangeRole: (value) =>
					setDraft((current) => ({ ...current, roleId: value })),
				onToggleOrganization: (organizationId) =>
					setDraft((current) => ({
						...current,
						organizationIds: toggleSelectedId(
							current.organizationIds,
							organizationId,
						),
					})),
				onSave: save,
				onClose: () => setIsCreateOpen(false),
			}}
			link={link}
			onRetry={reload}
			onOpenCreate={() => {
				setSaveErrorMessage(null);
				setIsCreateOpen(true);
			}}
			onCopyLink={copyLink}
			onCloseLink={() => setLink(null)}
		/>
	);
}
