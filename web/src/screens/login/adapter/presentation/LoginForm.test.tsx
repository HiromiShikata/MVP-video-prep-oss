import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LoginForm, type LoginFormProps } from "./LoginForm";

const baseProps: LoginFormProps = {
	email: "",
	password: "",
	onEmailChange: () => {},
	onPasswordChange: () => {},
	onSubmit: () => {},
	isSubmitting: false,
	errorMessage: null,
};

describe("LoginForm", () => {
	it.each<{
		name: string;
		props: Partial<LoginFormProps>;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "labels both fields and submits with the login button",
			props: {},
			contains: [
				'for="login-email"',
				'for="login-password"',
				'autoComplete="username"',
				'autoComplete="current-password"',
				'type="submit"',
				">ログイン<",
			],
			absent: ['role="alert"'],
		},
		{
			name: "shows the error as an alert",
			props: { errorMessage: "正しくありません。" },
			contains: ['role="alert"', "正しくありません。"],
			absent: [],
		},
		{
			name: "disables the fields and button while signing in",
			props: { isSubmitting: true },
			contains: ["ログイン中", "disabled"],
			absent: [],
		},
	])("$name", ({ props, contains, absent }) => {
		const markup = renderToStaticMarkup(
			<LoginForm {...baseProps} {...props} />,
		);
		for (const expected of contains) {
			expect(markup).toContain(expected);
		}
		for (const unexpected of absent) {
			expect(markup).not.toContain(unexpected);
		}
	});
});
