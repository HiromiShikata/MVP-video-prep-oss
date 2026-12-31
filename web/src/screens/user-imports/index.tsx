import { useState } from "react";
import { ForbiddenState } from "../../components/ui/ForbiddenState";
import { routePaths } from "../../routing/routes";
import { canOperate, type SessionState } from "../../session/session";
import {
	csvColumnStatusesOf,
	csvTemplateHrefOf,
	type CsvImportKind,
	type CsvImportResult,
} from "./domain/csvImport";
import { CsvImportView } from "./adapter/presentation/CsvImportView";
import { useRoles } from "../roles/adapter/repository/useRoles";
import {
	checkCsvImport,
	csvImportFailureOf,
	registerCsvImport,
} from "./adapter/repository/useCsvImport";

export type UserImportScreenProps = {
	tenantId: string;
	kind: CsvImportKind;
	session: SessionState;
};

/** Imports users (`users`) or organizations (`organizations`) from a CSV file. */
export function UserImportScreen({
	tenantId,
	kind,
	session,
}: UserImportScreenProps) {
	if (!canOperate(session, "user_invitation", "import")) {
		return <ForbiddenState title="この取り込みを行う権限がありません" />;
	}
	return <ImportLoaded tenantId={tenantId} kind={kind} />;
}

function ImportLoaded({
	tenantId,
	kind,
}: Omit<UserImportScreenProps, "session">) {
	const [fileName, setFileName] = useState<string | null>(null);
	const [csvText, setCsvText] = useState<string | null>(null);
	const [result, setResult] = useState<CsvImportResult>({ status: "none" });
	const [isBusy, setIsBusy] = useState(false);
	const [roleId, setRoleId] = useState<string | null>(null);
	const { state: roles } = useRoles(tenantId);
	const roleOptions =
		kind !== "users"
			? null
			: roles.status === "loaded"
				? roles.data.items
						.filter((role) => role.kind !== "superAdmin")
						.map((role) => ({ id: role.id, name: role.name }))
				: [];

	const selectFile = (file: File) => {
		setFileName(file.name);
		setCsvText(null);
		setResult({ status: "none" });
		file.text().then(
			(text) => setCsvText(text),
			() =>
				setResult({
					status: "failed",
					message: "ファイルを読めませんでした。別のファイルを選んでください。",
				}),
		);
	};

	const check = () => {
		if (csvText === null) {
			return;
		}
		setIsBusy(true);
		checkCsvImport(tenantId, kind, csvText, roleId).then(
			(response) => {
				setIsBusy(false);
				setResult({ status: "valid", rowCount: response.rowCount });
			},
			(error: unknown) => {
				setIsBusy(false);
				setResult(csvImportFailureOf(error));
			},
		);
	};

	const register = () => {
		if (csvText === null) {
			return;
		}
		setIsBusy(true);
		registerCsvImport(tenantId, kind, csvText, roleId).then(
			(response) => {
				setIsBusy(false);
				setResult({
					status: "registered",
					rowCount: response.rowCount,
					invitations: response.invitations,
				});
			},
			(error: unknown) => {
				setIsBusy(false);
				setResult(csvImportFailureOf(error));
			},
		);
	};

	return (
		<CsvImportView
			kind={kind}
			parentHref={
				kind === "users"
					? routePaths.tenantSection(tenantId, "users")
					: routePaths.tenantSection(tenantId, "organizations")
			}
			templateHref={csvTemplateHrefOf(kind)}
			fileName={fileName}
			columnStatuses={csvColumnStatusesOf(kind, csvText)}
			result={result}
			canImport
			isBusy={isBusy}
			roleOptions={roleOptions}
			roleId={roleId}
			onCopyInvitationLink={(acceptUrl) => {
				void navigator.clipboard.writeText(acceptUrl);
			}}
			onSelectFile={selectFile}
			onSelectRole={setRoleId}
			onCheck={check}
			onRegister={register}
		/>
	);
}
