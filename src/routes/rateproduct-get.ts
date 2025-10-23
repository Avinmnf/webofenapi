// /api/proxy/reactions/rate-product/[productId].ts
import express, { Request, Response } from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();
router.get("/:productId", async (req: Request, res: Response) => {
  const { productId } = req.params;
  const userId = req.query.userId as string | undefined; // logged-in user

  if (!productId) {
    return res.status(400).json({ success: false, error: "productId is required" });
  }

  try {
    // 1️⃣ Fetch all star ratings for this product
    const query = `
      query GetRatings($productId: ID!) {
        reactions(where: { product: { id: { equals: $productId } }, reactionType: { type: { equals: "star" } } }) {
          id
          user { id }  # reference the logged-in user
          value
        }
      }
    `;

    const data = await graphqlRequest(query, { productId });
    const ratings = data.reactions || [];

    // 2️⃣ Calculate total per star and average
    const counts: Record<number, number> = {};
    let totalValue = 0;

    ratings.forEach((r: { value: number }) => {
      const val = r.value || 0;
      counts[val] = (counts[val] || 0) + 1;
      totalValue += val;
    });

    const average = ratings.length > 0 ? totalValue / ratings.length : 0;

    // 3️⃣ Get current user's rating
    let userRating: number | null = null;
    if (userId) {
      const userReaction = ratings.find((r: { user: { id: string } }) => r.user.id === userId);
      userRating = userReaction?.value || null;
    }

    res.json({
      success: true,
      productId,
      totalRatings: ratings.length,
      counts,
      average,
      userRating,
    });
  } catch (error) {
    console.error("Error fetching product ratings:", error);
    res.status(500).json({ success: false, error: "Failed to fetch ratings" });
  }
});


export default router;
