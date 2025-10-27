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
    return res
      .status(400)
      .json({ success: false, error: "Invalid rating value" });
  }

  try {
    const purchaseCheckQuery = `
query HasPurchasedProduct($userId: ID!, $productId: ID!) {
  orderItems(
    where: {
      AND: [
        { variant: { product: { id: { equals: $productId } } } },
        { order: { 
            user: { id: { equals: $userId } }, 
            status: { not: { equals: "not_payed" } } 
          } 
        }
      ]
    }
  ) {
    id
  }
}
`;

    const purchaseRes = await graphqlRequest(purchaseCheckQuery, {
      userId,
      productId,
    });
    const hasPurchased = purchaseRes.orderItems?.length > 0;

    if (!hasPurchased) {
      return res.status(403).json({
        success: false,
        error: "You can only rate products you have purchased.",
      });
    }

    // 2️⃣ Fetch star reaction type for products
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
      return res.status(400).json({
        success: false,
        error: "Rate reaction type not found for products",
      });
    }

    if (value > rateType.maxStars) {
      return res.status(400).json({
        success: false,
        error: `Rating cannot exceed ${rateType.maxStars} stars`,
      });
    }

    // 3️⃣ Check if user already rated this product
    const checkQuery = `
      query CheckReaction($userId: ID!, $productId: ID!) {
        reactions(where: { 
          AND: [
            { user: { id: { equals: $userId } } },
            { product: { id: { equals: $productId } } }
          ]
        }) {
          id
          value
        }
      }
    `;
    const checkRes = await graphqlRequest(checkQuery, { userId, productId });
    const existingReaction = checkRes.reactions?.[0];

    // 4️⃣ If rating exists, update it
    if (existingReaction) {
      const updateMutation = `
        mutation UpdateRating($id: ID!, $value: Int!) {
          updateReaction(where: { id: $id }, data: { value: $value }) {
            id
            value
          }
        }
      `;
      const updateRes = await graphqlRequest(updateMutation, {
        id: existingReaction.id,
        value,
      });
      return res.json({
        success: true,
        updated: true,
        rating: updateRes.updateReaction,
        message: "Rating updated successfully",
      });
    }

    // 5️⃣ Otherwise, create a new one
    const createMutation = `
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
    const createRes = await graphqlRequest(createMutation, {
      reactionTypeId: rateType.id,
      productId,
      userId,
      value,
    });

    return res.json({
      success: true,
      created: true,
      rating: createRes.createReaction,
      message: "Rating created successfully",
    });
  } catch (error) {
    console.error("Failed to save or update product rating:", error);
    res
      .status(500)
      .json({ success: false, error: "Failed to save or update rating" });
  }
});

export default router;
