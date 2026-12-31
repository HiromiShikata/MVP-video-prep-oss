import { describe, expect, it } from "vitest";
import {
	extractImportSpecifiers,
	findBoundaryViolations,
	type SourceFile,
} from "./rules";

const reasonsFor = (file: SourceFile) =>
	findBoundaryViolations([file]).map((violation) => violation.reason);

describe("extractImportSpecifiers", () => {
	it.each([
		{
			name: "named import",
			source: `import { a } from "./a";`,
			expected: ["./a"],
		},
		{
			name: "type import",
			source: `import type { B } from "../b";`,
			expected: ["../b"],
		},
		{
			name: "re-export",
			source: `export { c } from "./c";`,
			expected: ["./c"],
		},
		{
			name: "side-effect import",
			source: `import "./theme.css";`,
			expected: ["./theme.css"],
		},
		{
			name: "dynamic import",
			source: `const m = await import("./d");`,
			expected: ["./d"],
		},
		{ name: "no import", source: `export const x = 1;`, expected: [] },
		{
			name: "string literals in a union type",
			source: `export type PermissionOperation = "view" | "import" | "invite";`,
			expected: [],
		},
		{
			name: "string literal text that looks like a statement",
			source: `const label = "import x from './x'";`,
			expected: [],
		},
		{
			name: "import type from a type-only position",
			source: `type Adapter = import("../adapter/d1").D1Adapter;`,
			expected: ["../adapter/d1"],
		},
	])("reads the specifiers of a $name", ({ source, expected }) => {
		expect(extractImportSpecifiers(source)).toEqual(expected);
	});
});

describe("findBoundaryViolations", () => {
	it.each([
		{
			name: "domain imports a sibling domain file",
			file: {
				path: "src/domain/order.ts",
				source: `import { id } from "./id";`,
			},
			reasons: [],
		},
		{
			name: "domain imports an adapter",
			file: {
				path: "src/domain/order.ts",
				source: `import { d1 } from "../adapter/d1";`,
			},
			reasons: ["domain file imports outside src/domain"],
		},
		{
			name: "domain imports a use case",
			file: {
				path: "src/domain/order.ts",
				source: `import { run } from "../usecase/run";`,
			},
			reasons: ["domain file imports outside src/domain"],
		},
		{
			name: "domain imports a framework package",
			file: {
				path: "src/domain/order.ts",
				source: `import { Hono } from "hono";`,
			},
			reasons: ["domain file imports a package"],
		},
		{
			name: "presentation imports a sibling hook",
			file: {
				path: "web/src/screens/x/adapter/presentation/Card.tsx",
				source: `import { useCardData } from "./useCardData";`,
			},
			reasons: ["presentation file imports a hook or repository"],
		},
		{
			name: "presentation imports a repository module",
			file: {
				path: "web/src/screens/x/adapter/presentation/Card.tsx",
				source: `import { fetchCard } from "../repository/api";`,
			},
			reasons: ["presentation file imports a hook or repository"],
		},
		{
			name: "component imports a hook from the shared UI folder",
			file: {
				path: "web/src/components/ui/Thing.tsx",
				source: `import { useThing } from "../../hooks/useThing";`,
			},
			reasons: ["presentation file imports a hook or repository"],
		},
		{
			name: "presentation imports React built-in hooks and the domain",
			file: {
				path: "web/src/screens/x/adapter/presentation/Card.tsx",
				source: `import { useState } from "react";\nimport { PRODUCT_NAME } from "../../../../../../src/domain/product";`,
			},
			reasons: [],
		},
		{
			name: "domain union type with import and invite literals is not an import",
			file: {
				path: "src/domain/entity/permission.ts",
				source: `export type PermissionOperation = "view" | "import" | "invite";`,
			},
			reasons: [],
		},
		{
			name: "domain file imports an adapter through a type-only import",
			file: {
				path: "src/domain/entity/permission.ts",
				source: `import type { D1Row } from "../../adapter/d1/row";`,
			},
			reasons: ["domain file imports outside src/domain"],
		},
		{
			name: "container file may import a hook",
			file: {
				path: "web/src/screens/x/index.tsx",
				source: `import { useCardData } from "./adapter/repository/useCardData";`,
			},
			reasons: [],
		},
	])("$name", ({ file, reasons }) => {
		expect(reasonsFor(file)).toEqual(reasons);
	});

	it("reports the path and specifier of each violation", () => {
		expect(
			findBoundaryViolations([
				{
					path: "src/domain/a.ts",
					source: `import { x } from "../worker/index";`,
				},
			]),
		).toEqual([
			{
				path: "src/domain/a.ts",
				specifier: "../worker/index",
				reason: "domain file imports outside src/domain",
			},
		]);
	});
});
