import type {
	ApiMembershipStatus,
	OrganizationRecord,
	TenantUserRecord,
} from "../../../api/tenantRecords";
import type { StatusTone } from "../../../components/ui/StatusBadge";

/** One organization as listed on the organizations screen. */
export type OrganizationListItem = {
	id: string;
	name: string;
	status: ApiMembershipStatus;
	/** The number of members, or null when the members cannot be read. */
	memberCount: number | null;
};

/** The API keeps no member count, so it is counted from the members' organizations. */
export const organizationListItemsOf = (
	organizations: ReadonlyArray<OrganizationRecord>,
	users: ReadonlyArray<TenantUserRecord> | null,
): ReadonlyArray<OrganizationListItem> =>
	organizations.map((organization) => ({
		id: organization.id,
		name: organization.name,
		status: organization.status,
		memberCount:
			users === null
				? null
				: users.filter((user) => user.organizationIds.includes(organization.id))
						.length,
	}));

export type OrganizationStatusBadge = {
	tone: StatusTone;
	label: string;
};

export const organizationStatusBadge = (
	status: ApiMembershipStatus,
): OrganizationStatusBadge =>
	status === "active"
		? { tone: "success", label: "有効" }
		: { tone: "neutral", label: "停止中" };

/** The same rules as the API: a name is 1 to 100 characters after trimming. */
export const organizationNameError = (name: string): string | null => {
	const trimmed = name.trim();
	if (trimmed === "") {
		return "組織の名前を入力してください。";
	}
	if (trimmed.length > 100) {
		return "組織の名前は 100 文字以内で入力してください。";
	}
	return null;
};
