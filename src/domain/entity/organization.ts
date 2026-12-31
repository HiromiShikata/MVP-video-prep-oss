export type OrganizationStatus = "active" | "suspended";

export type Organization = {
	id: string;
	tenantId: string;
	name: string;
	status: OrganizationStatus;
	memberCount?: number;
};
