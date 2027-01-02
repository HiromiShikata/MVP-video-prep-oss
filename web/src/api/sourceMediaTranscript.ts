import { browserApiClient } from "./browserApiClient";

export const rerunSourceMediaTranscript = (
	tenantId: string,
	sourceMediaId: string,
) =>
	browserApiClient.request({
		method: "POST",
		path: `/api/tenants/${encodeURIComponent(tenantId)}/source-media/${encodeURIComponent(sourceMediaId)}/transcript`,
	});
