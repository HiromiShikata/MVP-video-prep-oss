import "@fontsource/noto-sans-jp/400.css";
import "@fontsource/noto-sans-jp/700.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./theme.css";
import { App } from "./App";

const root = document.getElementById("root");
if (root === null) {
	throw new Error("Root element #root is missing from index.html");
}

createRoot(root).render(
	<StrictMode>
		<App />
	</StrictMode>,
);
