// routes/userorders.ts
import express from 'express';
import jwt from 'jsonwebtoken';
import { graphqlRequest } from '../../lib/graphqlClient';

const router = express.Router();
const secret = process.env.AUTH_SECRET;

router.get('/', async (req, res) => {
    const token = req.cookies.token;

    if (!token) {
        return res.status(401).json({ message: 'Not logged in' });
    }

    try {
        const decoded = jwt.verify(token, secret!) as { userId: string };
        const userId = decoded.userId;

        const query = `
      query($userId: ID!) {
        orders(where: { user: { id: { equals: $userId } } }) {
          id
          customerName
          status
          totalPrice
          createdAt
          items {
            quantity
            price
            variant {
              product {
                title
              }
              attributeValues {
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

        const data = await graphqlRequest(query, { userId });
        if (!data.orders) {
            return res.status(404).json({ message: 'No orders found' });
        }

        return res.json({ orders: data.orders });
    } catch (err) {
        console.error('❌ Error verifying token or fetching orders:', err);
        return res.status(401).json({ message: 'Invalid token or server error' });
    }
});

export default router;
