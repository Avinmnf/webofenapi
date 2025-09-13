// routes/orders.ts
import express, { Request, Response } from "express";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import { graphqlRequest } from "../../lib/graphqlClient";

dotenv.config();

const router = express.Router();
const secret = process.env.AUTH_SECRET!;

type ItemIn = { variantId: string; quantity: number };
type GqlVariant = {
  id: string;
  product: {
    id: string;
    basePrice?: number | null;
    category?: { id: string } | null;
  } | null;
  prices: {
    amount: number;
    validFrom?: string | null;
    createdAt?: string | null;
  }[];
  stockTransactions: { quantity: number }[];
  // active discounts at variant level
  discounts: { id: string; percentage: number }[];
};
type GqlProductDiscount = { id: string; percentage: number };
type GqlCategoryDiscount = { id: string; percentage: number };
type Coupon = {
  id: string;
  discountPercentage: number;
  minTotal?: number | null;
  maxDiscount?: number | null;
  startDate?: string | null;
  endDate?: string | null;
  active: boolean;
  usedCount: number;
  maxUses?: number | null;
  product?: { id: string } | null;
  category?: { id: string } | null;
};

const NOW_ISO = () => new Date().toISOString();

function pickBestDiscount(
  variantLevel: { id: string; percentage: number }[] = [],
  productLevel: GqlProductDiscount[] = [],
  categoryLevel: GqlCategoryDiscount[] = []
): { id: string | null; percentage: number } {
  // Priority: variant > product > category (highest percentage within each level)
  const top = (arr: { id: string; percentage: number }[]) =>
    arr.reduce<{ id: string | null; percentage: number }>(
      (best, d) =>
        d.percentage > best.percentage
          ? { id: d.id, percentage: d.percentage }
          : best,
      { id: null, percentage: 0 }
    );

  const v = top(variantLevel);
  const p = top(productLevel as any);
  const c = top(categoryLevel as any);

  // Return first non-zero in priority order
  if (v.percentage > 0) return v;
  if (p.percentage > 0) return p;
  if (c.percentage > 0) return c;
  return { id: null, percentage: 0 };
}

async function loadCouponByCode(code?: string | null): Promise<Coupon | null> {
  if (!code) return null;
  const q = `
    query ($code: String!) {
      coupons(where: { code: { equals: $code }, active: { equals: true } }, take: 1) {
        id
        discountPercentage
        minTotal
        maxDiscount
        startDate
        endDate
        active
        usedCount
        maxUses
        product { id }
        category { id }
      }
    }
  `;
  const r = await graphqlRequest(q, { code });
  return r.coupons?.[0] ?? null;
}

function couponValidNow(c: Coupon): string | null {
  const now = new Date(NOW_ISO());
  if (c.startDate && new Date(c.startDate) > now)
    return "Coupon not active yet";
  if (c.endDate && new Date(c.endDate) < now) return "Coupon expired";
  if (!c.active) return "Coupon inactive";
  if (c.maxUses != null && c.usedCount >= c.maxUses)
    return "Coupon usage limit reached";
  return null;
}

router.post("/", async (req: Request, res: Response) => {
  // ---- Auth ----
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: "Not logged in" });

  let userId: string;
  try {
    const decoded = jwt.verify(token, secret) as { userId: string };
    userId = decoded.userId;
  } catch {
    return res.status(401).json({ error: "Invalid token" });
  }

  // ---- Input ----
  const {
    customerName,
    customerPhone,
    address,
    items, // [{ variantId, quantity }]
    couponCode, // optional
  }: {
    customerName: string;
    customerPhone: string;
    address: string;
    items: ItemIn[];
    couponCode?: string | null;
  } = req.body;

  if (!items?.length)
    return res.status(400).json({ error: "No items to order" });

  try {
    const nowISO = NOW_ISO();

    // ---- Load coupon (if provided) ----
    const coupon = await loadCouponByCode(couponCode || null);
    if (coupon) {
      const invalid = couponValidNow(coupon);
      if (invalid) return res.status(400).json({ error: invalid });
    }

    // ---- Load variants with prices, stock, relationships, and active discounts ----
    const variantIds = Array.from(new Set(items.map((i) => i.variantId)));
    const variantsQuery = `
      query ($ids: [ID!]!, $now: DateTime!) {
        variants(where: { id: { in: $ids } }) {
          id
          prices(orderBy: [{ validFrom: desc }, { createdAt: desc }], take: 1) { amount validFrom createdAt }
          stockTransactions { quantity }
          product {
            id
            basePrice
            category { id }
            discounts(where: { active: { equals: true }, startDate: { lte: $now }, endDate: { gte: $now } }) {
              id percentage
            }
          }
          discounts(where: { active: { equals: true }, startDate: { lte: $now }, endDate: { gte: $now } }) {
            id percentage
          }
          productCategory: product {
            category {
              id
              discounts(where: { active: { equals: true }, startDate: { lte: $now }, endDate: { gte: $now } }) {
                id percentage
              }
            }
          }
        }
      }
    `;
    const vRes = await graphqlRequest(variantsQuery, {
      ids: variantIds,
      now: nowISO,
    });

    const variantsById: Record<
      string,
      GqlVariant & {
        productDiscounts?: GqlProductDiscount[];
        categoryDiscounts?: GqlCategoryDiscount[];
      }
    > = {};

    for (const v of vRes.variants as any[]) {
      const categoryDiscounts = v.productCategory?.category?.discounts ?? [];
      const productDiscounts = v.product?.discounts ?? [];
      variantsById[v.id] = {
        id: v.id,
        product: v.product,
        prices: v.prices ?? [],
        stockTransactions: v.stockTransactions ?? [],
        discounts: v.discounts ?? [],
        productDiscounts,
        categoryDiscounts,
      };
    }

    // ---- Build order lines with server-trusted pricing ----
    type Line = {
      variantId: string;
      quantity: number;
      originalUnit: number;
      finalUnit: number;
      discountId: string | null;
      couponApplied: boolean;
    };
    const lines: Line[] = [];

    for (const it of items) {
      const v = variantsById[it.variantId];
      if (!v)
        return res
          .status(400)
          .json({ error: `Variant not found: ${it.variantId}` });

      const currentStock = (v.stockTransactions || []).reduce(
        (s, t) => s + (t.quantity ?? 0),
        0
      );
      if (currentStock < it.quantity) {
        return res
          .status(400)
          .json({ error: `Not enough stock for variant ${it.variantId}` });
      }

      // Get current "list cd ap" (original) from variant price or product.basePrice
      const variantPrice = v.prices?.[0]?.amount ?? null;
      const productBase = v.product?.basePrice ?? null;
      const originalUnit = variantPrice ?? productBase ?? 0;

      // Apply best active Discount (priority: variant > product > category)
      const bestDiscount = pickBestDiscount(
        v.discounts,
        v.productDiscounts,
        v.categoryDiscounts
      );
      let afterDiscount = originalUnit;
      let appliedDiscountId: string | null = null;
      if (bestDiscount.percentage > 0) {
        afterDiscount = Math.max(
          0,
          Math.floor(originalUnit * (1 - bestDiscount.percentage / 100))
        );
        appliedDiscountId = bestDiscount.id;
      }

      lines.push({
        variantId: it.variantId,
        quantity: it.quantity,
        originalUnit,
        finalUnit: afterDiscount,
        discountId: appliedDiscountId,
        couponApplied: false,
      });
    }

    // ---- Cart-level numbers before coupon ----
    const subtotal = lines.reduce((s, l) => s + l.originalUnit * l.quantity, 0);
    let afterDiscountTotal = lines.reduce(
      (s, l) => s + l.finalUnit * l.quantity,
      0
    );

    // ---- Apply coupon if any (and if it matches product/category restrictions) ----
    let couponDiscountTotal = 0;

    if (coupon) {
      // Determine which lines are eligible for this coupon
      const eligibleIdx: number[] = lines
        .map((l, idx) => {
          if (!coupon.product && !coupon.category) return idx; // sitewide coupon
          const v = variantsById[l.variantId];
          const productId = v.product?.id;
          const categoryId = v.product?.category?.id;
          if (coupon.product && productId === coupon.product.id) return idx;
          if (coupon.category && categoryId === coupon.category.id) return idx;
          return -1;
        })
        .filter((i) => i >= 0);

      // Eligible subtotal is based on price AFTER catalog discount but BEFORE coupon
      const eligibleSubtotal = eligibleIdx.reduce(
        (s, idx) => s + lines[idx].finalUnit * lines[idx].quantity,
        0
      );

      // Min total check
      if (coupon.minTotal != null && eligibleSubtotal < coupon.minTotal) {
        return res
          .status(400)
          .json({ error: `Minimum cart total for coupon: ${coupon.minTotal}` });
      }

      // Compute coupon raw discount
      const pct = coupon.discountPercentage / 100;
      let rawCouponDiscount = Math.floor(eligibleSubtotal * pct);
      if (coupon.maxDiscount != null) {
        rawCouponDiscount = Math.min(rawCouponDiscount, coupon.maxDiscount);
      }
      couponDiscountTotal = Math.max(0, rawCouponDiscount);

      if (couponDiscountTotal > 0 && eligibleSubtotal > 0) {
        // Distribute coupon discount proportionally across eligible lines
        let remaining = couponDiscountTotal;
        eligibleIdx.forEach((idx, i) => {
          const line = lines[idx];
          const lineSubtotal = line.finalUnit * line.quantity;
          const portion =
            i === eligibleIdx.length - 1
              ? remaining
              : Math.floor(
                  (lineSubtotal / eligibleSubtotal) * couponDiscountTotal
                );
          remaining -= portion;

          // convert a total discount into a per-unit reduction
          const perUnitReduction = Math.floor(portion / line.quantity);
          line.finalUnit = Math.max(0, line.finalUnit - perUnitReduction);
          line.couponApplied = perUnitReduction > 0;
        });
      }

      afterDiscountTotal = lines.reduce(
        (s, l) => s + l.finalUnit * l.quantity,
        0
      );
    }

    const discountTotal = subtotal - afterDiscountTotal;
    const totalPrice = afterDiscountTotal;

    // ---- Create Order ----
    const createOrderMutation = `
      mutation ($data: OrderCreateInput!) {
        createOrder(data: $data) { id }
      }
    `;
    const orderInput: any = {
      customerName,
      customerPhone,
      address,
      status: "pending",
      subtotal,
      discountTotal,
      totalPrice,
      user: { connect: { id: userId } },
    };
    if (coupon) orderInput.coupon = { connect: { id: coupon.id } };

    const orderRes = await graphqlRequest(createOrderMutation, {
      data: orderInput,
    });
    const orderId: string = orderRes.createOrder.id;

    // ---- Create OrderItems & StockTransactions ----
    const createItemMutation = `
      mutation ($data: OrderItemCreateInput!) {
        createOrderItem(data: $data) { id }
      }
    `;
    const createStockMutation = `
      mutation ($data: StockTransactionCreateInput!) {
        createStockTransaction(data: $data) { id }
      }
    `;
    // ---- GraphQL query to fetch product input fields ----
    const productFieldsQuery = `
  query ($productId: ID!) {
    product(where: { id: $productId }) {
      inputFields {
        id
        label
        fieldType
        required
        placeholder
      }
    }
  }
`;

    // ---- GraphQL mutation to create OrderItemInputValue ----
    const createInputValueMutation = `
  mutation ($data: OrderItemInputValueCreateInput!) {
    createOrderItemInputValue(data: $data) { id }
  }
`;

    for (const l of lines) {
      const itemData: any = {
        order: { connect: { id: orderId } },
        variant: { connect: { id: l.variantId } },
        quantity: l.quantity,
        originalPrice: l.originalUnit,
        finalPrice: l.finalUnit,
      };
      if (l.discountId)
        itemData.appliedDiscount = { connect: { id: l.discountId } };
      if (coupon) itemData.appliedCoupon = { connect: { id: coupon.id } };

      // Create the OrderItem
      const orderItemRes = await graphqlRequest(createItemMutation, {
        data: itemData,
      });
      const orderItemId = orderItemRes.createOrderItem.id;

      // Create stock transaction
      await graphqlRequest(createStockMutation, {
        data: {
          variant: { connect: { id: l.variantId } },
          quantity: -l.quantity,
          type: "sale",
          note: `Order ${orderId}`,
        },
      });

      // ---- Create empty OrderItemInputValues ----
      const variantData = variantsById[l.variantId];
      const productId = variantData.product?.id;
      if (productId) {
        const productFieldsRes = await graphqlRequest(productFieldsQuery, {
          productId,
        });
        const inputFields = productFieldsRes.product?.inputFields ?? [];

        for (const f of inputFields) {
          await graphqlRequest(createInputValueMutation, {
            data: {
              orderItem: { connect: { id: orderItemId } },
              field: { connect: { id: f.id } },
              value: "",
            },
          });
        }
      }
    }

    // ---- Increment coupon.usedCount if coupon used ----
    if (coupon && couponDiscountTotal > 0) {
      const bumpCoupon = `
        mutation ($id: ID!, $usedCount: Int!) {
          updateCoupon(where: { id: $id }, data: { usedCount: $usedCount }) { id }
        }
      `;
      await graphqlRequest(bumpCoupon, {
        id: coupon.id,
        usedCount: (coupon.usedCount || 0) + 1,
      });
    }

    return res.json({ success: true, orderId });
  } catch (e) {
    console.error("Order error:", e);
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
