import { useState } from "react";
import { ApiError } from "../../api/apiClient";
import { ForbiddenState } from "../../components/ui/ForbiddenState";
import { EMPTY_CELL_LABEL, listCellText } from "../../format/listCell";
import { routePaths } from "../../routing/routes";
import { canOperate, type SessionState } from "../../session/session";
import { formatInvitationExpiry } from "../tenant-create/domain/tenantCreateInput";
import {
	canCancelInvitation,
	hasInvitationDraftErrors,
	invitationStateBadge,
	NO_INVITATION_DRAFT_ERRORS,
	toggleOrganizationId,
	validateInvitationDraft,
	type InvitationDraft,
	type InvitationDraftErrors,
	type InvitationListItem,
} from "./domain/invitationListItem";
import {
	InvitationListView,
	type InvitationLinkView,
	type InvitationOptionView,
	type InvitationRowView,
} from "./adapter/presentation/InvitationListView";
import {
	cancelInvitation,
	createInvitation,
	useInvitations,
	useOrganizationOptions,
	useRoleOptions,
	type InvitationOption,
} from "./adapter/repository/useInvitations";

export type InvitationsScreenProps = {
	tenantId: string;
	session: SessionState;
};

const EMPTY_DRAFT: InvitationDraft = {
	email: "",
	roleId: "",
	organizationIds: [],
};

const nameOf = (options: ReadonlyArray<InvitationOption>, id: string): string =>
	options.find((option) => option.id === id)?.name ?? EMPTY_CELL_LABEL;

const rowsOf = (
	items: ReadonlyArray<InvitationListItem>,
	roles: ReadonlyArray<InvitationOption>,
	organizations: ReadonlyArray<InvitationOption>,
): ReadonlyArray<InvitationRowView> =>
	items.map((item) => {
		const badge = invitationStateBadge(item.state);
		return {
			id: item.id,
			email: item.email,
			organizationNames: listCellText(
				item.organizationIds.map((id) => nameOf(organizations, id)),
			),
			roleName: nameOf(roles, item.roleId),
			badgeTone: badge.tone,
			badgeLabel: badge.label,
			expiresLabel: formatInvitationExpiry(item.expiresAt),
			canCancel: canCancelInvitation(item),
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
	const { state, reload } = useInvitations(tenantId);
	const roleOptions = useRoleOptions(tenantId);
	const organizationOptions = useOrganizationOptions(tenantId);
	const roles =
		roleOptions.state.status === "loaded" ? roleOptions.state.data.items : [];
	const organizations =
		organizationOptions.state.status === "loaded"
			? organizationOptions.state.data.items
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
				reload();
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

	const cancel = (invitationId: string) => {
		setActionErrorMessage(null);
		cancelInvitation(tenantId, invitationId).then(
			() => reload(),
			() =>
				setActionErrorMessage(
					"招待を取り消せませんでした。時間をおいて再度お試しください。",
				),
		);
	};

	const roleSelectOptions: ReadonlyArray<InvitationOptionView> = roles.map(
		(role) => ({ value: role.id, label: role.name }),
	);
	const organizationSelectOptions: ReadonlyArray<InvitationOptionView> =
		organizations.map((organization) => ({
			value: organization.id,
			label: organization.name,
		}));

	return (
		<InvitationListView
			state={
				state.status === "loaded"
					? {
							status: "loaded",
							data: rowsOf(state.data.items, roles, organizations),
						}
					: state
			}
			usersHref={routePaths.tenantSection(tenantId, "users")}
			canInvite={canOperate(session, "user_invitation", "invite")}
			actionErrorMessage={actionErrorMessage}
			create={{
				isOpen: isCreateOpen,
				draft,
				errors: draftErrors,
				roleOptions: roleSelectOptions,
				organizations: organizationSelectOptions,
				isSaving,
				saveErrorMessage,
				onChangeEmail: (value) =>
					setDraft((current) => ({ ...current, email: value })),
				onChangeRole: (value) =>
					setDraft((current) => ({ ...current, roleId: value })),
				onToggleOrganization: (organizationId) =>
					setDraft((current) => ({
						...current,
						organizationIds: toggleOrganizationId(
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
			onCancelInvitation={cancel}
			onCopyLink={copyLink}
			onCloseLink={() => setLink(null)}
		/>
	);
}
