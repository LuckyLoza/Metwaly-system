import { z } from "zod";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { applySyncOperation, createCustomer, createExpense, createMovement, createProduct, createSale, createService, getStoreData, getSummary } from "./db";

const category = z.enum(["dish", "cameras", "sound"]);

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),
  store: router({
    data: protectedProcedure.query(async () => ({ data: await getStoreData(), summary: await getSummary() })),
    addProduct: protectedProcedure.input(z.object({
      sku: z.string().min(1), name: z.string().min(2), category, unitPrice: z.number().nonnegative(), costPrice: z.number().nonnegative(), stock: z.number().int().nonnegative(), minStock: z.number().int().nonnegative(),
    })).mutation(({ input }) => createProduct(input)),
    addCustomer: protectedProcedure.input(z.object({
      name: z.string().min(2), phone: z.string().optional(), address: z.string().optional(), type: z.enum(["customer", "supplier", "both"]), notes: z.string().optional(),
    })).mutation(({ input }) => createCustomer(input)),
    addExpense: protectedProcedure.input(z.object({
      category: z.string().min(1), amount: z.number().positive(), description: z.string().optional(), expenseDate: z.coerce.date().optional(),
    })).mutation(({ input }) => createExpense(input)),
    addService: protectedProcedure.input(z.object({
      serviceType: z.enum(["dish", "cameras", "sound", "maintenance"]), customerId: z.number().int().positive().optional(), site: z.string().min(2), status: z.enum(["scheduled", "in_progress", "completed"]), cost: z.number().nonnegative(), collected: z.number().nonnegative(), scheduledDate: z.coerce.date().optional(), notes: z.string().optional(),
    })).mutation(({ input }) => createService(input)),
    addMovement: protectedProcedure.input(z.object({
      productId: z.number().int().positive(), productName: z.string().min(1), type: z.enum(["in", "out"]), quantity: z.number().int().positive(), reason: z.string().min(2), notes: z.string().optional(),
    })).mutation(({ input }) => createMovement(input)),
    addSale: protectedProcedure.input(z.object({
      customerId: z.number().int().positive().optional(), paymentMethod: z.enum(["cash", "instapay", "card", "credit"]), total: z.number().positive(), saleDate: z.coerce.date().optional(), items: z.array(z.object({ productId: z.number().int().positive(), productName: z.string(), quantity: z.number().int().positive(), unitPrice: z.number().positive(), lineTotal: z.number().positive() })).min(1),
    })).mutation(({ input }) => createSale(input)),
    sync: protectedProcedure.input(z.object({
      operations: z.array(z.object({ id: z.string().min(1), type: z.string().min(1), payload: z.any() })).max(100),
    })).mutation(async ({ input }) => {
      const results = [];
      for (const operation of input.operations) results.push(await applySyncOperation(operation));
      return { results };
    }),
  }),
});

export type AppRouter = typeof appRouter;
