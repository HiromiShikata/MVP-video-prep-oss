import { Hono } from "hono";
import { PRODUCT_NAME } from "../domain/product";
import type { Env } from "./env";

export const app = new Hono<{ Bindings: Env }>();

app.get("/api/health", (c) => c.json({ product: PRODUCT_NAME, status: "ok" }));

export default app;
