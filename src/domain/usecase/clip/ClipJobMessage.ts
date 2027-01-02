export type ClipJobMessage = {
	kind: "continue";
	tenantId: string;
	sourceMediaId: string;
};
