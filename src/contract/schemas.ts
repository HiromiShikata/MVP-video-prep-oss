import { z } from "zod";
import { PRODUCT_NAME } from "../domain/product";

export const healthResponseSchema = z.object({
	product: z.literal(PRODUCT_NAME),
	status: z.literal("ok"),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
