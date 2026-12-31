import type { OrganizationStatus } from "../../../../../src/domain/entity/organization";
import type { StatusTone } from "../../../components/ui/StatusBadge";

/** One organization of the tenant as listed on the organizations screen. */
export type OrganizationListItem = {
	id: string;
	name: string;
	status: OrganizationStatus;
	memberCount: number;
};

export type OrganizationStatusBadge = {
	tone: StatusTone;
	label: string;
};

export const organizationStatusBadge = (
	status: OrganizationStatus,
): OrganizationStatusBadge =>
	status === "active"
		? { tone: "success", label: "有効" }
		: { tone: "neutral", label: "停止中" };
