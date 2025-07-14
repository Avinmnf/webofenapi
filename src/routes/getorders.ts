import express from 'express';
import { graphqlRequest } from '../../lib/graphqlClient';

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const query = `
      query {
        orders {
          id
          customerName
          customerPhone
          address
          status
          totalPrice
          createdAt
          items {
            id
            quantity
            price
            variant {
              id
              product {
                title
              }
              attributeValues {
                id
                value
                attribute {
                  name
                }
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
      totalPrice: order.totalPrice,
      createdAt: order.createdAt,
      items: order.items.map((item: any) => ({
        id: item.id,
        quantity: item.quantity,
        price: item.price,
        variant: {
          product: {
            title: item.variant.product.title,
          },
          attributeValues: item.variant.attributeValues.map((av: any) => ({
            attribute: { name: av.attribute.name },
            value: av.value,
          })),
        },
      })),
    }));

    res.json({ orders });
  } catch (error: any) {
    console.error('❌ Error fetching orders:', error);
    res.status(500).json({ error: 'Server error fetching orders' });
  }
});

export default router;
