// routes/ratings.ts
import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { graphqlRequest } from '../../lib/graphqlClient';

const router = Router();
const secret = process.env.AUTH_SECRET!;

const ORDER_ITEM_CHECK = `
  query OICheck($orderItemId: ID!) {
    orderItem(where: { id: $orderItemId }) {
      id
      order { user { id } }
      variant { product { id } }
    }
  }
`;

const CREATE_RATING = `
  mutation CreateRating($data: RatingCreateInput!) {
    createRating(data: $data) { id value }
  }
`;

const FIND_EXISTING_RATING_BY_ORDER_ITEM = `
  query FindRating($userId: ID!, $orderItemId: ID!) {
    ratings(where: { user: { id: { equals: $userId } }, orderItem: { id: { equals: $orderItemId } } }) {
      id
    }
  }
`;

const FIND_EXISTING_RATING_BY_POST = `
  query FindPostRating($userId: ID!, $postId: ID!) {
    ratings(where: { user: { id: { equals: $userId } }, post: { id: { equals: $postId } } }) {
      id
    }
  }
`;

router.post('/', async (req: Request, res: Response) => {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });

  const { value, productId, postId, orderItemId } = req.body as {
    value: number;
    productId?: string;
    postId?: string;
    orderItemId?: string;
  };

  if (!value || value < 1 || value > 5) {
    return res.status(400).json({ error: 'Rating value must be 1..5' });
  }

  try {
    const { userId } = jwt.verify(token, secret) as { userId: string };

    // PRODUCT rating branch
    if (productId) {
      if (!orderItemId) return res.status(400).json({ error: 'orderItemId is required for product rating' });

      const oiData = await graphqlRequest(ORDER_ITEM_CHECK, { orderItemId });
      const oi = oiData.orderItem;
      if (!oi) return res.status(400).json({ error: 'Invalid orderItemId' });
      if (oi.order.user.id !== userId) return res.status(403).json({ error: 'Order item does not belong to you' });
      if (oi.variant.product.id !== productId) return res.status(400).json({ error: 'orderItem does not match product' });

      const existing = await graphqlRequest(FIND_EXISTING_RATING_BY_ORDER_ITEM, { userId, orderItemId });
      if (existing.ratings?.length) return res.status(409).json({ error: 'You already rated for this order item' });

      const data = await graphqlRequest(CREATE_RATING, {
        data: {
          value,
          user: { connect: { id: userId } },
          product: { connect: { id: productId } },
          orderItem: { connect: { id: orderItemId } },
        },
      });
      return res.status(201).json({ ok: true, rating: data.createRating });
    }

    // POST rating branch
    if (postId) {
      const existing = await graphqlRequest(FIND_EXISTING_RATING_BY_POST, { userId, postId });
      if (existing.ratings?.length) return res.status(409).json({ error: 'You already rated this post' });

      const data = await graphqlRequest(CREATE_RATING, {
        data: {
          value,
          user: { connect: { id: userId } },
          post: { connect: { id: postId } },
        },
      });
      return res.status(201).json({ ok: true, rating: data.createRating });
    }

    return res.status(400).json({ error: 'Either productId or postId is required' });
  } catch (err) {
    console.error('rating error:', err);
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
});

export default router;
