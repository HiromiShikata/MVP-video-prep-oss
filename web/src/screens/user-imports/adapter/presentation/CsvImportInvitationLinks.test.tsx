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
	fileName: "members.csv",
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
	result,
});

const registered: CsvImportResult = {
	status: "registered",
	rowCount: 2,
	invitations: [
		{
			id: "i1",
			email: "a@example.com",
			acceptUrl: "https://example.test/invitations/accept?token=t1",
		},
		{
			id: "i2",
			email: "b@example.com",
			acceptUrl: "https://example.test/invitations/accept?token=t2",
		},
	],
};

const copyButtonCount = (markup: string): number =>
	markup.split(">コピー<").length - 1;

describe("CsvImportView invitation links after a user import", () => {
	it("shows the link of each registered user with a copy button and says it is shown only now", () => {
		const markup = renderToStaticMarkup(
			<CsvImportView {...baseProps} {...withResult(registered)} />,
		);
		expect(markup).toContain("2 行を登録しました。");
		expect(markup).toContain("招待リンク");
		expect(markup).toContain("a@example.com");
		expect(markup).toContain(
			"https://example.test/invitations/accept?token=t1",
		);
		expect(markup).toContain("b@example.com");
		expect(markup).toContain(
			"https://example.test/invitations/accept?token=t2",
		);
		expect(markup).toContain("今だけ表示されます");
		expect(copyButtonCount(markup)).toBe(2);
		expect(markup).toContain('aria-label="a@example.com の招待リンクをコピー"');
	});

	it("shows the links only after a registration that created invitations", () => {
		const afterRegistration = renderToStaticMarkup(
			<CsvImportView {...baseProps} {...withResult(registered)} />,
		);
		expect(afterRegistration).toContain("今だけ表示されます");

		const check = renderToStaticMarkup(
			<CsvImportView
				{...baseProps}
				{...withResult({ status: "valid", rowCount: 2 })}
			/>,
		);
		const organizationImport = renderToStaticMarkup(
			<CsvImportView
				{...baseProps}
				{...withResult({ status: "registered", rowCount: 2, invitations: [] })}
			/>,
		);
		for (const markup of [check, organizationImport]) {
			expect(markup).toContain("2 行");
			expect(markup).not.toContain("招待リンク");
			expect(markup).not.toContain("今だけ表示されます");
			expect(markup).not.toContain(">コピー<");
		}
	});
});
