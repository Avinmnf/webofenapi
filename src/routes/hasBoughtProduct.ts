import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import { graphqlRequest } from '../../lib/graphqlClient';

dotenv.config();
const router = Router();
const secret = process.env.AUTH_SECRET;

const CHECK_PURCHASE_QUERY = `
  query CheckPurchase($userId: ID!, $productId: ID!) {
    orderItems(where: {
      order: { user: { id: { equals: $userId } } },
      variant: { product: { id: { equals: $productId } } }
    }) {
      id
    }
  }
`;

router.get('/', async (req: Request, res: Response) => {
  const token = req.cookies.token;
  const productId = req.query.productId as string;

  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: No token provided' });
  }
  if (!productId) {
    return res.status(400).json({ error: 'Missing productId' });
  }

  try {
    const decoded = jwt.verify(token, secret!) as { userId: string };
    const userId = decoded.userId;

    const data = await graphqlRequest(CHECK_PURCHASE_QUERY, { userId, productId });
    const hasBought = data.orderItems.length > 0;

    return res.json({ hasBought });
  } catch (err) {
    console.error('Error verifying token or checking purchase:', err);
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
});

export default router;
