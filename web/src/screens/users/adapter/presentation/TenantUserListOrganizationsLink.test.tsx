import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
	TenantUserListView,
	type TenantUserListViewProps,
} from "./TenantUserListView";

const baseProps: TenantUserListViewProps = {
	state: { status: "loaded", data: [] },
	canImport: false,
	canInvite: false,
	canSuspend: false,
	currentUserEmail: "someone-else@example.com",
	suspendTarget: null,
	isSuspending: false,
	actionErrorMessage: null,
	onRetry: () => {},
	onImport: () => {},
	onInvite: () => {},
	onRequestSuspend: () => {},
	onCancelSuspend: () => {},
	onConfirmSuspend: () => {},
	onOpenOrganizations: () => {},
};

describe("TenantUserListView organizations link", () => {
	it("offers a link to the organizations screen from the users screen", () => {
		const markup = renderToStaticMarkup(<TenantUserListView {...baseProps} />);
		expect(markup).toContain(">組織を見る<");
	});
});
