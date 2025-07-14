import express, { Request, Response } from 'express';
import { graphqlRequest } from '../../lib/graphqlClient';

const router = express.Router();

type StockTransaction = {
  quantity?: number;
};

router.post('/', async (req: Request, res: Response) => {
  const {
    customerName,
    customerPhone,
    address,
    items,
  }: {
    customerName: string;
    customerPhone: string;
    address: string;
    items: { variantId: string; quantity: number; price: number }[];
  } = req.body;

  try {
    let totalPrice = 0;

    for (const item of items) {
      const variantQuery = `
        query ($id: ID!) {
          variant(where: { id: $id }) {
            id
            prices(orderBy: { validFrom: desc }, take: 1) {
              amount
            }
            stockTransactions {
              quantity
            }
          }
        }
      `;

      const variantRes = await graphqlRequest(variantQuery, { id: item.variantId });
      const variant = variantRes.variant;

      if (!variant) {
        return res.status(400).json({ error: `Variant not found for ID ${item.variantId}` });
      }

      const currentStock = Array.isArray(variant.stockTransactions)
        ? variant.stockTransactions.reduce((sum: number, t: StockTransaction) => sum + (t.quantity ?? 0), 0)
        : 0;

      if (currentStock < item.quantity) {
        return res.status(400).json({ error: `Not enough stock for variant ${variant.id}` });
      }

      const priceToUse = item.price ?? (variant.prices?.[0]?.amount ?? 0);
      totalPrice += item.quantity * priceToUse;
    }

    // 1. Create the Order
    const createOrderMutation = `
      mutation ($data: OrderCreateInput!) {
        createOrder(data: $data) {
          id
        }
      }
    `;

    const orderRes = await graphqlRequest(createOrderMutation, {
      data: {
        customerName,
        customerPhone,
        address,
        totalPrice,
        status: 'pending',
      },
    });

    const orderId = orderRes.createOrder.id;

    // 2. Create OrderItems and StockTransactions
    for (const item of items) {
      // Create OrderItem
      const orderItemMutation = `
        mutation ($data: OrderItemCreateInput!) {
          createOrderItem(data: $data) {
            id
          }
        }
      `;
      await graphqlRequest(orderItemMutation, {
        data: {
          order: { connect: { id: orderId } },
          variant: { connect: { id: item.variantId } },
          quantity: item.quantity,
          price: item.price,
        },
      });

      // Create StockTransaction (sale)
      const stockMutation = `
        mutation ($data: StockTransactionCreateInput!) {
          createStockTransaction(data: $data) {
            id
          }
        }
      `;
      await graphqlRequest(stockMutation, {
        data: {
          variant: { connect: { id: item.variantId } },
          quantity: -item.quantity,
          type: 'sale',
          note: `Order ${orderId}`,
        },
      });
    }

    res.status(200).json({ success: true, orderId });
  } catch (err) {
    console.error('Order error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
