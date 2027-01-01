import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
	csvColumnStatusesOf,
	csvTemplateHrefOf,
	type CsvImportResult,
} from "../../domain/csvImport";
import { CsvImportView, type CsvImportViewProps } from "./CsvImportView";

const baseProps: CsvImportViewProps = {
	kind: "users",
	parentHref: "/tenants/t1/users",
	templateHref: csvTemplateHrefOf("users"),
	fileName: null,
	columnStatuses: csvColumnStatusesOf("users", null),
	result: { status: "none" },
	canImport: true,
	isBusy: false,
	roleOptions: null,
	roleId: null,
	onSelectFile: () => {},
	onSelectRole: () => {},
	onCheck: () => {},
	onRegister: () => {},
};

const withResult = (result: CsvImportResult): Partial<CsvImportViewProps> => ({
	fileName: "members.csv",
	result,
});

describe("CsvImportView", () => {
	it.each<{
		name: string;
		props: Partial<CsvImportViewProps>;
		contains: ReadonlyArray<string>;
		absent: ReadonlyArray<string>;
	}>([
		{
			name: "before a file is chosen: the template, the undecided columns and no result",
			props: {},
			contains: [
				"ユーザーと組織の取り込み",
				"ひな形をダウンロード",
				"ファイルを選ぶ",
				"未選択",
				"未確定",
				"検証結果がありません",
				"必須",
				"任意",
			],
			absent: ['role="alert"'],
		},
		{
			name: "a faulty file lists each row with its number and reason and says nothing was registered",
			props: withResult({
				status: "invalid",
				rows: [
					{ rowNumber: 2, reason: "email_invalid" },
					{ rowNumber: 5, reason: "display_language_invalid" },
				],
			}),
			contains: [
				"2 行目",
				"メールアドレスの形式が正しくありません",
				"5 行目",
				"表示言語は ja か en にしてください",
				"2 行に誤りがあります。1 行も登録していません。",
				'role="alert"',
			],
			absent: ["検証結果がありません"],
		},
		{
			name: "a user import asks for the role every imported user gets, with the roles to choose from",
			props: {
				roleOptions: [{ id: "role-reviewer", name: "Example reviewer" }],
				roleId: null,
			},
			contains: [
				"ロール",
				'<option value="role-reviewer">Example reviewer</option>',
			],
			absent: [],
		},
		{
			name: "a valid check says the rows will be registered on the import action",
			props: withResult({ status: "valid", rowCount: 3 }),
			contains: [
				"3 行を検証しました。",
				"「取り込む」を押すと登録されます。",
				">取り込む<",
			],
			absent: ['role="alert"'],
		},
		{
			name: "a registered file reports the count",
			props: withResult({ status: "registered", rowCount: 3 }),
			contains: ["3 行を登録しました。"],
			absent: [],
		},
		{
			name: "a failed check shows its message as an alert",
			props: withResult({
				status: "failed",
				message: "通信できませんでした。",
			}),
			contains: ['role="alert"', "通信できませんでした。"],
			absent: [],
		},
		{
			name: "without permission the import action is absent",
			props: { canImport: false },
			contains: ["検証"],
			absent: [">取り込む<"],
		},
		{
			name: "the organization import uses its own title and parent",
			props: {
				kind: "organizations",
				parentHref: "/tenants/t1/organizations",
				columnStatuses: csvColumnStatusesOf("organizations", null),
			},
			contains: ["組織の取り込み", "名前"],
			absent: ["メールアドレス"],
		},
	])("$name", ({ props, contains, absent }) => {
		const markup = renderToStaticMarkup(
			<CsvImportView {...baseProps} {...props} />,
		);
		for (const expected of contains) {
			expect(markup).toContain(expected);
		}
		for (const unexpected of absent) {
			expect(markup).not.toContain(unexpected);
		}
	});

	it("places the primary import action above the two secondary actions on a phone", () => {
		const markup = renderToStaticMarkup(
			<CsvImportView
				{...baseProps}
				fileName="members.csv"
				result={{ status: "valid", rowCount: 2 }}
			/>,
		);
		expect(markup).toContain("grid grid-cols-[max-content_max-content]");
		expect(markup).toMatch(/col-span-2[^>]*>取り込む</);
	});
	it("keeps the template download label on one line on a phone", () => {
		const markup = renderToStaticMarkup(
			<CsvImportView {...baseProps} fileName="members.csv" />,
		);
		expect(markup).toMatch(
			/<a [^>]*whitespace-nowrap[^>]*>ひな形をダウンロード<\/a>/,
		);
	});
});
