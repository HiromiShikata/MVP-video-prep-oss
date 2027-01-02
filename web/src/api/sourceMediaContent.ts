export const sourceMediaContentPath = (
	tenantId: string,
	sourceMediaId: string,
): string =>
	`/api/tenants/${encodeURIComponent(tenantId)}/source-media/${encodeURIComponent(sourceMediaId)}/content`;
