import { and, desc, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { nanoid } from "nanoid";
import {
  customers,
  expenses,
  inventoryMovements,
  products,
  saleItems,
  sales,
  services,
  syncOperations,
  InsertUser,
  users,
} from "../drizzle/schema";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};
  const textFields = ["name", "email", "loginMethod"] as const;
  for (const field of textFields) {
    if (user[field] !== undefined) {
      values[field] = user[field] ?? null;
      updateSet[field] = user[field] ?? null;
    }
  }
  if (user.lastSignedIn !== undefined) {
    values.lastSignedIn = user.lastSignedIn;
    updateSet.lastSignedIn = user.lastSignedIn;
  }
  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  } else if (user.openId === ENV.ownerOpenId) {
    values.role = "admin";
    updateSet.role = "admin";
  }
  if (!values.lastSignedIn) values.lastSignedIn = new Date();
  if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();
  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result[0];
}

export async function getStoreData() {
  const db = await getDb();
  if (!db) return null;
  const [productRows, customerRows, saleRows, movementRows, expenseRows, serviceRows] = await Promise.all([
    db.select().from(products).orderBy(desc(products.updatedAt)).limit(300),
    db.select().from(customers).orderBy(desc(customers.updatedAt)).limit(300),
    db.select().from(sales).orderBy(desc(sales.saleDate)).limit(100),
    db.select().from(inventoryMovements).orderBy(desc(inventoryMovements.movementDate)).limit(150),
    db.select().from(expenses).orderBy(desc(expenses.expenseDate)).limit(100),
    db.select().from(services).orderBy(desc(services.scheduledDate)).limit(100),
  ]);
  return { products: productRows, customers: customerRows, sales: saleRows, movements: movementRows, expenses: expenseRows, services: serviceRows };
}

export async function createProduct(input: {
  sku: string; name: string; category: "dish" | "cameras" | "sound"; unitPrice: number;
  costPrice: number; stock: number; minStock: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.insert(products).values({ ...input, unitPrice: input.unitPrice.toFixed(2), costPrice: input.costPrice.toFixed(2) });
  return { ok: true };
}

export async function createCustomer(input: {
  name: string; phone?: string; address?: string; type: "customer" | "supplier" | "both"; notes?: string;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.insert(customers).values(input);
  return { ok: true };
}

export async function createExpense(input: { category: string; amount: number; description?: string; expenseDate?: Date }) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.insert(expenses).values({ ...input, amount: input.amount.toFixed(2) });
  return { ok: true };
}

export async function createService(input: {
  serviceType: "dish" | "cameras" | "sound" | "maintenance"; customerId?: number; site: string;
  status: "scheduled" | "in_progress" | "completed"; cost: number; collected: number; scheduledDate?: Date; notes?: string;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  if (input.collected > input.cost) throw new Error("Collected amount cannot exceed service cost");
  await db.insert(services).values({ ...input, cost: input.cost.toFixed(2), collected: input.collected.toFixed(2) });
  return { ok: true };
}

export async function createMovement(input: {
  productId: number; productName: string; type: "in" | "out"; quantity: number; reason: string; notes?: string;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.transaction(async tx => {
    const product = (await tx.select({ stock: products.stock }).from(products).where(eq(products.id, input.productId)).limit(1))[0];
    if (!product) throw new Error("Product not found");
    const nextStock = input.type === "in" ? product.stock + input.quantity : product.stock - input.quantity;
    if (nextStock < 0) throw new Error("Insufficient stock");
    await tx.update(products).set({ stock: nextStock }).where(eq(products.id, input.productId));
    await tx.insert(inventoryMovements).values({ ...input, balanceAfter: nextStock });
  });
  return { ok: true };
}

export async function createSale(input: {
  customerId?: number; paymentMethod: "cash" | "instapay" | "card" | "credit"; total: number; saleDate?: Date;
  items: Array<{ productId: number; productName: string; quantity: number; unitPrice: number; lineTotal: number }>;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  if (!input.items.length) throw new Error("Sale must include at least one item");
  const calculatedTotal = input.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
  if (Math.abs(calculatedTotal - input.total) > 0.01) throw new Error("Sale total does not match line items");
  const invoiceNo = `INV-${nanoid(8).toUpperCase()}`;

  await db.transaction(async tx => {
    const stockRows = [] as Array<{ item: typeof input.items[number]; stock: number }>;
    for (const item of input.items) {
      const product = (await tx.select({ stock: products.stock }).from(products).where(eq(products.id, item.productId)).limit(1))[0];
      if (!product) throw new Error("Product not found");
      if (product.stock < item.quantity) throw new Error(`Insufficient stock for ${item.productName}`);
      stockRows.push({ item, stock: product.stock });
    }

    await tx.insert(sales).values({ invoiceNo, customerId: input.customerId, total: calculatedTotal.toFixed(2), paymentMethod: input.paymentMethod, saleDate: input.saleDate });
    const sale = (await tx.select({ id: sales.id }).from(sales).where(eq(sales.invoiceNo, invoiceNo)).limit(1))[0];
    if (!sale) throw new Error("Sale was not created");
    await tx.insert(saleItems).values(input.items.map(item => ({ saleId: sale.id, productId: item.productId, productName: item.productName, quantity: item.quantity, unitPrice: item.unitPrice.toFixed(2), lineTotal: (item.quantity * item.unitPrice).toFixed(2) })));
    for (const { item, stock } of stockRows) {
      const nextStock = stock - item.quantity;
      await tx.update(products).set({ stock: nextStock }).where(eq(products.id, item.productId));
      await tx.insert(inventoryMovements).values({ productId: item.productId, productName: item.productName, type: "out", quantity: item.quantity, reason: `بيع ${invoiceNo}`, balanceAfter: nextStock });
    }
  });
  return { ok: true, invoiceNo };
}

export async function applySyncOperation(operation: { id: string; type: string; payload: any }) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const existing = await db.select({ operationId: syncOperations.operationId }).from(syncOperations).where(eq(syncOperations.operationId, operation.id)).limit(1);
  if (existing.length) return { operationId: operation.id, duplicate: true };

  let result: any;
  switch (operation.type) {
    case "addProduct": result = await createProduct(operation.payload); break;
    case "addCustomer": result = await createCustomer(operation.payload); break;
    case "addExpense": result = await createExpense(operation.payload); break;
    case "addService": result = await createService(operation.payload); break;
    case "addMovement": result = await createMovement(operation.payload); break;
    case "addSale": result = await createSale(operation.payload); break;
    default: throw new Error(`Unsupported sync operation: ${operation.type}`);
  }
  await db.insert(syncOperations).values({ operationId: operation.id, operationType: operation.type });
  return { operationId: operation.id, result };
}

export async function getSummary() {
  const db = await getDb();
  if (!db) return null;
  const [salesSum, expensesSum, lowStock, openServices, customerCount] = await Promise.all([
    db.select({ total: sql<string>`COALESCE(SUM(${sales.total}), 0)` }).from(sales).where(sql`DATE(${sales.saleDate}) = CURRENT_DATE`),
    db.select({ total: sql<string>`COALESCE(SUM(${expenses.amount}), 0)` }).from(expenses).where(sql`DATE(${expenses.expenseDate}) = CURRENT_DATE`),
    db.select({ count: sql<number>`COUNT(*)` }).from(products).where(sql`${products.stock} <= ${products.minStock}`),
    db.select({ count: sql<number>`COUNT(*)` }).from(services).where(eq(services.status, "scheduled")),
    db.select({ count: sql<number>`COUNT(*)` }).from(customers),
  ]);
  return { salesToday: Number(salesSum[0]?.total ?? 0), expensesToday: Number(expensesSum[0]?.total ?? 0), lowStock: Number(lowStock[0]?.count ?? 0), openServices: Number(openServices[0]?.count ?? 0), customers: Number(customerCount[0]?.count ?? 0) };
}
