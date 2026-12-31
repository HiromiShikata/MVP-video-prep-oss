import {
	defaultRecordClient,
	type RecordClient,
} from "../../../../api/tenantRecords";
import { useApiResource } from "../../../../api/useApiResource";
import type { TenantSettingsInput } from "../../domain/tenantSettingsInput";

/** The tenant as `GET /api/tenants/{tenantId}` answers it. */
export type TenantSettingsResponse = {
	tenant: {
		id: string;
		name: string;
		status: "active" | "suspended";
		sourceMediaRetentionDays: number;
		createdAt: string;
	};
};

const tenantPath = (tenantId: string): string =>
	`/api/tenants/${encodeURIComponent(tenantId)}`;

export const useTenantSettings = (tenantId: string) =>
	useApiResource<TenantSettingsResponse>(
		tenantPath(tenantId),
		"テナント設定を読み込めませんでした。",
	);

/** `PATCH /api/tenants/{tenantId}` saves the name and the retention days. */
export const saveTenantSettings = (
	tenantId: string,
	input: TenantSettingsInput,
	client: RecordClient = defaultRecordClient,
): Promise<TenantSettingsResponse> =>
	client.request<TenantSettingsResponse>({
		method: "PATCH",
		path: tenantPath(tenantId),
		body: {
			name: input.name.trim(),
			sourceMediaRetentionDays: Number(input.sourceMediaRetentionDays.trim()),
		},
	});
