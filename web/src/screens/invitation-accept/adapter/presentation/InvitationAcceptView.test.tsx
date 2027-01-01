import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
	InvitationAcceptView,
	type InvitationAcceptViewProps,
} from "./InvitationAcceptView";

const baseProps: InvitationAcceptViewProps = {
	productName: "StyleCut",
	lookup: {
		status: "loaded",
		data: { tenant: { name: "Example Tenant" }, email: "member@example.com" },
	},
	onRetry: () => {},
	input: { name: "", password: "", passwordConfirmation: "" },
	errors: { name: null, password: null, passwordConfirmation: null },
	onChangeName: () => {},
	onChangePassword: () => {},
	onChangePasswordConfirmation: () => {},
	onSubmit: () => {},
	isSubmitting: false,
	submitErrorMessage: null,
};

describe("InvitationAcceptView", () => {
	it.each<{
		name: string;
		props: Partial<InvitationAcceptViewProps>;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "loaded: shows the tenant and the invited address read-only, then the form",
			props: {},
			contains: [
				"Example Tenant",
				"member@example.com",
				'for="invitation-name"',
				'autoComplete="new-password"',
				">登録<",
			],
			absent: ['role="alert"', 'role="status"'],
		},
		{
			name: "loading: shows the loading status and no form",
			props: { lookup: { status: "loading" } },
			contains: ['role="status"'],
			absent: ['for="invitation-name"'],
		},
		{
			name: "failed: shows the reason and no form",
			props: { lookup: { status: "failed", message: "期限が切れています" } },
			contains: ['role="alert"', "期限が切れています", "再読み込み"],
			absent: ['for="invitation-name"'],
		},
		{
			name: "field errors are linked to their inputs",
			props: {
				errors: {
					name: "名前を入力してください。",
					password: null,
					passwordConfirmation: "パスワードが一致しません。",
				},
			},
			contains: [
				'aria-describedby="invitation-name-error"',
				'aria-describedby="invitation-password-confirmation-error"',
			],
			absent: [],
		},
		{
			name: "submitting disables the register button",
			props: { isSubmitting: true },
			contains: ["登録中", "disabled"],
			absent: [],
		},
	])("$name", ({ props, contains, absent }) => {
		const markup = renderToStaticMarkup(
			<InvitationAcceptView {...baseProps} {...props} />,
		);
		for (const expected of contains) {
			expect(markup).toContain(expected);
		}
		for (const unexpected of absent) {
			expect(markup).not.toContain(unexpected);
		}
	});

	it("places the submit button after the fields", () => {
		const markup = renderToStaticMarkup(
			<InvitationAcceptView {...baseProps} />,
		);
		expect(
			markup.indexOf('for="invitation-password-confirmation"'),
		).toBeLessThan(markup.indexOf(">登録<"));
	});

	it("makes the submit button full width, as on the login screen", () => {
		const markup = renderToStaticMarkup(
			<InvitationAcceptView {...baseProps} />,
		);
		expect(markup).toMatch(/type="submit"[^>]*class="[^"]*w-full/);
	});
});
