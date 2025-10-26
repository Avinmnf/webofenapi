// src/routes/rateproduct-get.ts
import express, { Request, Response } from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

router.get("/:productId", async (req: Request, res: Response) => {
  const { productId } = req.params;
  const { userId } = req.query as { userId?: string };

  if (!productId) {
    return res.status(400).json({ success: false, error: "productId is required" });
  }

  try {
    // 1️⃣ Fetch star reaction type for products
    const typeQuery = `
      query ReactionTypesForProduct {
        reactionSettings(where: { module: { equals: "product" } }) {
          reactionTypes {
            id
            type
            maxStars
          }
        }
      }
    `;
    const typeRes = await graphqlRequest(typeQuery, {});
    const reactionTypes = typeRes.reactionSettings?.[0]?.reactionTypes || [];
    const rateType = reactionTypes.find((r: any) => r.type === "star");

    if (!rateType) {
      // No star type found, return empty rating
      return res.json({
        productId,
        totalRatings: 0,
        counts: {},
        average: 0,
        userRating: null,
        maxStars: 5,
      });
    }

    // 2️⃣ Fetch all reactions for this product
    const reactionsQuery = `
      query Ratings($productId: ID!) {
        reactions(where: { product: { id: { equals: $productId } }, reactionType: { id: { equals: "${rateType.id}" } } }) {
          value
          user { id }
        }
      }
    `;
    const totalsRes = await graphqlRequest(reactionsQuery, { productId });
    const reactions = totalsRes.reactions || [];

    const counts: Record<number, number> = {};
    let total = 0;

    reactions.forEach((r: any) => {
      counts[r.value] = (counts[r.value] || 0) + 1;
      total += r.value;
    });

    const totalRatings = reactions.length;
    const average = totalRatings > 0 ? total / totalRatings : 0;
    const userRating = userId
      ? reactions.find((r: any) => r.user?.id === userId)?.value ?? null
      : null;

    return res.json({
      productId,
      totalRatings,
      counts,
      average,
      userRating,
      maxStars: rateType.maxStars || 5,
    });
  } catch (error) {
    console.error("Failed to fetch product ratings:", error);
    return res.status(500).json({
      productId,
      totalRatings: 0,
      counts: {},
      average: 0,
      userRating: null,
      maxStars: 5,
    });
  }
});

export default router;
