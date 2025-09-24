import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { graphqlRequest } from '../../lib/graphqlClient';

const router = Router();
const secret = process.env.AUTH_SECRET!;

const FIND_COUPON = `
  query FindCoupon($code: String!) {
    coupons(where: { code: { equals: $code }, active: { equals: true } }) {
      id
      title
      code
      discountPercentage
      minTotal
      maxDiscount
      startDate
      endDate
      maxUses
      usedCount
      users { id }
    }
  }
`;

const INCREMENT_USED_COUNT = `
  mutation IncrementUsedCount($id: ID!, $usedCount: Int!) {
    updateCoupon(where: { id: $id }, data: { usedCount: $usedCount }) {
      id
      usedCount
    }
  }
`;

router.post('/', async (req: Request, res: Response) => {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });

  const { code, cartTotal } = req.body as { code: string; cartTotal: number };
  if (!code) return res.status(400).json({ error: 'Coupon code is required' });
  if (typeof cartTotal !== 'number') return res.status(400).json({ error: 'Cart total must be a number' });

  try {
    const { userId } = jwt.verify(token, secret) as { userId: string };

    // Find coupon
    const couponData = await graphqlRequest(FIND_COUPON, { code });
    const coupons = couponData.coupons;
    if (!coupons?.length) return res.status(404).json({ error: 'Coupon not found or inactive' });

    const coupon = coupons[0];

    const now = new Date();

    // Check dates
    if (coupon.startDate && now < new Date(coupon.startDate)) return res.status(400).json({ error: 'Coupon is not active yet' });
    if (coupon.endDate && now > new Date(coupon.endDate)) return res.status(400).json({ error: 'Coupon has expired' });

    // Check max uses
    if (coupon.maxUses && coupon.usedCount >= coupon.maxUses) return res.status(400).json({ error: 'Coupon usage limit reached' });

    // Check min total
    if (coupon.minTotal && cartTotal < coupon.minTotal) return res.status(400).json({ error: `Coupon valid only for cart total above ${coupon.minTotal}` });

    // Check user restriction
    if (coupon.users?.length && !coupon.users.some((u: any) => u.id === userId)) {
      return res.status(403).json({ error: 'You are not eligible for this coupon' });
    }

    // Calculate discount
    let discountAmount = Math.floor(cartTotal * (coupon.discountPercentage / 100));
    if (coupon.maxDiscount) discountAmount = Math.min(discountAmount, coupon.maxDiscount);

    return res.json({
      ok: true,
      coupon: {
        id: coupon.id,
        title: coupon.title,
        code: coupon.code,
        discountPercentage: coupon.discountPercentage,
        minTotal: coupon.minTotal,
        maxDiscount: coupon.maxDiscount,
      },
      discountAmount,
    });
  } catch (err) {
    console.error('validate coupon error:', err);
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
});

export default router;
