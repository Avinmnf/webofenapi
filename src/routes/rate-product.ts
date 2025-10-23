// /api/proxy/reactions/rate-product.ts
import express, { Request, Response } from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();
router.post("/", async (req: Request, res: Response) => {
  const { userId, productId, value } = req.body;

  if (!userId || !productId || value === undefined) {
    return res.status(400).json({
      success: false,
      error: "userId, productId, and value are required",
    });
  }

  if (typeof value !== "number" || value < 1) {
    return res.status(400).json({ success: false, error: "Invalid rating value" });
  }

  try {
    // 1️⃣ Fetch the star reaction type for products
    const typeQuery = `
      query ReactionTypesForProduct {
        reactionSettings(where: { module: "product" }) {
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
      return res.status(400).json({ success: false, error: "Rate reaction type not found for products" });
    }

    if (value > rateType.maxStars) {
      return res.status(400).json({ success: false, error: `Rating cannot exceed ${rateType.maxStars} stars` });
    }

    // 2️⃣ Check if user already rated this product
    const checkQuery = `
      query CheckReaction($userId: ID!, $productId: ID!) {
        reactions(where: {
          user: { id: { equals: $userId } },
          product: { id: { equals: $productId } }
        }) {
          id
        }
      }
    `;

    const checkRes = await graphqlRequest(checkQuery, { userId, productId });

    if (checkRes.reactions?.length > 0) {
      return res.status(400).json({ success: false, error: "You have already rated this product" });
    }

    // 3️⃣ Create new rating
    const mutation = `
      mutation CreateRating($reactionTypeId: ID!, $productId: ID!, $userId: ID!, $value: Int!) {
        createReaction(
          data: {
            user: { connect: { id: $userId } },
            reactionType: { connect: { id: $reactionTypeId } },
            product: { connect: { id: $productId } },
            value: $value
          }
        ) {
          id
          value
        }
      }
    `;

    const result = await graphqlRequest(mutation, {
      reactionTypeId: rateType.id,
      productId,
      userId,
      value,
    });

    res.json({ success: true, rating: result.createReaction });
  } catch (error) {
    console.error("Failed to save product rating:", error);
    res.status(500).json({ success: false, error: "Failed to save rating" });
  }
});


export default router;
