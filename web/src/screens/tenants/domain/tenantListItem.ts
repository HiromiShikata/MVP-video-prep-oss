export type TenantStatus = "active" | "suspended";

export type TenantListItem = {
	id: string;
	name: string;
	status: TenantStatus;
};

export type TenantStatusBadge = {
	tone: "success" | "neutral";
	label: string;
};

/** The badge for a tenant status. The label is Japanese; the code stays in data. */
export const tenantStatusBadge = (status: TenantStatus): TenantStatusBadge =>
	status === "active"
		? { tone: "success", label: "有効" }
		: { tone: "neutral", label: "停止中" };
