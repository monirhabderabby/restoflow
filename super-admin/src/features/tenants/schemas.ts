import { z } from "zod";

export const slugify = (v: string): string =>
  v
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

export const tenantFormSchema = z.object({
  logoUrl: z.string().min(1, "Upload a logo"),
  name: z.string().trim().min(2, "At least 2 characters").max(80),
  hqAddress: z.string().trim().min(3, "Enter the HQ address").max(300),
  subdomain: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$/,
      "Use 3–40 lowercase letters, digits or hyphens",
    ),
  slogan: z.string().trim().max(120).optional(),
});
export type TenantFormValues = z.infer<typeof tenantFormSchema>;

export const adminFormSchema = z.object({
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(10, "At least 10 characters").max(100),
});
export type AdminFormValues = z.infer<typeof adminFormSchema>;
