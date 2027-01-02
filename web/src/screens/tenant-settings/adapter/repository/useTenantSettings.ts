import { browserApiClient } from "../../../../api/browserApiClient";
import { useApiResource } from "../../../../api/useApiResource";
import type { TenantSettingsInput } from "../../domain/tenantSettingsInput";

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

export const saveTenantSettings = (
	tenantId: string,
	input: TenantSettingsInput,
): Promise<TenantSettingsResponse> =>
	browserApiClient.request<TenantSettingsResponse>({
		method: "PATCH",
		path: tenantPath(tenantId),
		body: {
			name: input.name.trim(),
			sourceMediaRetentionDays: Number(input.sourceMediaRetentionDays.trim()),
		},
	});
