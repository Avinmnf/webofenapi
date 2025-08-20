// routes/coupons.ts
import express, { Request, Response } from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

type CartItem = {
  variantId: string;
  quantity: number;
  unitPrice?: number; // optional from client; server will not trust it for final calc
};

router.post("/validate", async (req: Request, res: Response) => {
  try {
    const {
      code,
      cartTotal,
      items,
    }: { code: string; cartTotal?: number; items?: CartItem[] } = req.body;

    if (!code) return res.status(400).json({ error: "Coupon code is required" });

    // 1) Load coupon
    const couponQuery = `
      query ($code: String!) {
        coupons(where: { code: { equals: $code }, active: { equals: true } }, take: 1) {
          id
          title
          code
          discountPercentage
          minTotal
          maxDiscount
          startDate
          endDate
          usedCount
          maxUses
          product { id title }
          category { id title }
        }
      }
    `;
    const cRes = await graphqlRequest(couponQuery, { code });
    const coupon = cRes.coupons?.[0];
    if (!coupon) return res.status(404).json({ error: "Coupon not found or inactive" });

    // 2) Date window & usage checks
    const nowISO = new Date().toISOString();
    if (coupon.startDate && new Date(coupon.startDate) > new Date(nowISO)) {
      return res.status(400).json({ error: "Coupon is not active yet" });
    }
    if (coupon.endDate && new Date(coupon.endDate) < new Date(nowISO)) {
      return res.status(400).json({ error: "Coupon has expired" });
    }
    if (coupon.maxUses != null && coupon.usedCount >= coupon.maxUses) {
      return res.status(400).json({ error: "Coupon usage limit reached" });
    }

    // 3) Determine relevant cart value (and which items it can apply to)
    let applicableItems: CartItem[] = items ?? [];
    if (coupon.product || coupon.category) {
      // Need items to validate applicability
      if (!items || items.length === 0) {
        return res.status(400).json({ error: "Cart items are required for this coupon" });
      }

      // Fetch variant->product->category ids for filtering
      const ids = Array.from(new Set(items.map((i) => i.variantId)));
      const variantsQuery = `
        query ($ids: [ID!]!) {
          variants(where: { id: { in: $ids } }) {
            id
            product { id title category { id title } }
          }
        }
      `;
      const vRes = await graphqlRequest(variantsQuery, { ids });
      const variantMap: Record<string, { productId: string; categoryId?: string }> = {};
      for (const v of vRes.variants || []) {
        variantMap[v.id] = {
          productId: v.product?.id,
          categoryId: v.product?.category?.id,
        };
      }

      const targetProductId = coupon.product?.id || null;
      const targetCategoryId = coupon.category?.id || null;

      applicableItems = items.filter((it) => {
        const meta = variantMap[it.variantId];
        if (!meta) return false;
        if (targetProductId && meta.productId === targetProductId) return true;
        if (targetCategoryId && meta.categoryId === targetCategoryId) return true;
        return false;
      });

      if (applicableItems.length === 0) {
        return res.status(400).json({ error: "Coupon does not apply to any cart items" });
      }
    }

    // 4) Compute applicable subtotal (client may have sent cartTotal; prefer items if present)
    let applicableSubtotal = 0;
    if (applicableItems.length) {
      // If unitPrice not provided, server will compute during order creation; here we best-effort
      // For validation UX, accept unitPrice fallback, else require cartTotal
      const missingPrice = applicableItems.some((i) => typeof i.unitPrice !== "number");
      if (missingPrice) {
        if (typeof cartTotal !== "number") {
          return res.status(400).json({ error: "Cart totals or item prices are required to validate coupon" });
        }
        applicableSubtotal = cartTotal; // best-effort fallback
      } else {
        applicableSubtotal = applicableItems.reduce(
          (s, i) => s + (i.unitPrice! * i.quantity),
          0
        );
      }
    } else if (typeof cartTotal === "number") {
      applicableSubtotal = cartTotal;
    } else {
      return res.status(400).json({ error: "Cart totals are required to validate coupon" });
    }

    if (coupon.minTotal != null && applicableSubtotal < coupon.minTotal) {
      return res.status(400).json({ error: `Minimum cart total for this coupon is ${coupon.minTotal}` });
    }

    // 5) Compute discount preview
    const pct = coupon.discountPercentage / 100;
    let rawDiscount = Math.floor(applicableSubtotal * pct);
    if (coupon.maxDiscount != null) {
      rawDiscount = Math.min(rawDiscount, coupon.maxDiscount);
    }

    return res.json({
      ok: true,
      coupon: {
        id: coupon.id,
        title: coupon.title,
        code: coupon.code,
        discountPercentage: coupon.discountPercentage,
        minTotal: coupon.minTotal,
        maxDiscount: coupon.maxDiscount,
        product: coupon.product ? { id: coupon.product.id, title: coupon.product.title } : null,
        category: coupon.category ? { id: coupon.category.id, title: coupon.category.title } : null,
      },
      discountPreview: rawDiscount,
      message: `Coupon applied: ${coupon.discountPercentage}%`,
    });
  } catch (e) {
    console.error("Coupon validate error:", e);
    return res.status(500).json({ error: "Internal server error" });
  }
});

export default router;
