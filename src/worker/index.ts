import { Hono } from "hono";
import { createApiApp } from "../adapter/entry-points/api/app";
import { PRODUCT_NAME } from "../domain/product";
import type { Env } from "./env";

export const app = new Hono<{ Bindings: Env }>();

app.get("/api/health", (c) => c.json({ product: PRODUCT_NAME, status: "ok" }));
app.route("/api", createApiApp());

export default app;
