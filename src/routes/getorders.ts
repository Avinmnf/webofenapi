//src/routes/getorders.ts
import express from "express";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
import { graphqlRequest } from "../../lib/graphqlClient";

dotenv.config();

const router = express.Router();
const secret = process.env.AUTH_SECRET!;

type OrderItemInput = {
  variantId: string;
  quantity: number;
  originalPrice: number;
  finalPrice: number;
  appliedCouponId?: string | null;
};

// ----- GET: Fetch all orders -----
router.get("/", async (req, res) => {
  try {
    const query = `
      query {
        orders {
          id
          customerName
          customerPhone
          address
          status
          subtotal
          discountTotal
          totalPrice
          createdAt
          coupon { id code discountPercentage }
          items {
            id
            quantity
            originalPrice
            finalPrice
            appliedDiscount { id percentage }
            appliedCoupon { id code discountPercentage }
            variant {
              id
              product { id title }
              attributeValues {
                id
                value
                attribute { name }
              }
            }
          }
        }
      }
    `;

    const data = await graphqlRequest(query);
    const rawOrders = data.orders || [];

    const orders = rawOrders.map((order: any) => ({
      id: order.id,
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      address: order.address,
      status: order.status,
      subtotal: order.subtotal,
      discountTotal: order.discountTotal,
      totalPrice: order.totalPrice,
      coupon: order.coupon ? {
        id: order.coupon.id,
        code: order.coupon.code,
        discountPercentage: order.coupon.discountPercentage
      } : null,
      createdAt: order.createdAt,
      items: order.items.map((item: any) => ({
        id: item.id,
        quantity: item.quantity,
        originalPrice: item.originalPrice,
        finalPrice: item.finalPrice,
        appliedDiscount: item.appliedDiscount
          ? { id: item.appliedDiscount.id, percentage: item.appliedDiscount.percentage }
          : null,
        appliedCoupon: item.appliedCoupon
          ? { id: item.appliedCoupon.id, code: item.appliedCoupon.code, discountPercentage: item.appliedCoupon.discountPercentage }
          : null,
        variant: {
          product: {
            title: item?.variant?.product?.title || "Unknown Product",
          },
          attributeValues: (item?.variant?.attributeValues || []).map((av: any) => ({
            attribute: { name: av?.attribute?.name || "Unknown Attribute" },
            value: av?.value || "Unknown Value",
          })),
        },
      })),
    }));

    res.json({ orders });
  } catch (error: any) {
    console.error("❌ Error fetching orders:", error);
    res.status(500).json({ error: "Server error fetching orders" });
  }
});

// ----- POST: Create a new order -----
router.post("/", async (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: "Not logged in" });

  let userId: string;
  try {
    const decoded = jwt.verify(token, secret) as { userId: string };
    userId = decoded.userId;
  } catch {
    return res.status(401).json({ error: "Invalid token" });
  }

  const { customerName, customerPhone, address, items, couponId }: { 
    customerName: string;
    customerPhone: string;
    address: string;
    items: OrderItemInput[];
    couponId?: string | null;
  } = req.body;

  if (!items?.length) return res.status(400).json({ error: "No items provided" });

  try {
    const subtotal = items.reduce((sum, i) => sum + i.originalPrice * i.quantity, 0);
    const discountTotal = items.reduce((sum, i) => sum + (i.originalPrice - i.finalPrice) * i.quantity, 0);
    const totalPrice = subtotal - discountTotal;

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
    if (couponId) orderInput.coupon = { connect: { id: couponId } };

    const orderRes = await graphqlRequest(createOrderMutation, { data: orderInput });
    const orderId: string = orderRes.createOrder.id;

    // ---- Create Order Items ----
    const createItemMutation = `
      mutation ($data: OrderItemCreateInput!) {
        createOrderItem(data: $data) { id }
      }
    `;

    for (const item of items) {
      const itemData: any = {
        order: { connect: { id: orderId } },
        variant: { connect: { id: item.variantId } },
        quantity: item.quantity,
        originalPrice: item.originalPrice,
        finalPrice: item.finalPrice,
      };
      if (item.appliedCouponId) itemData.appliedCoupon = { connect: { id: item.appliedCouponId } };
      await graphqlRequest(createItemMutation, { data: itemData });
    }

    res.json({ success: true, orderId });
  } catch (error: any) {
    console.error("❌ Error creating order:", error);
    res.status(500).json({ error: "Server error creating order" });
  }
});

export default router;
