import { Router, Request, Response } from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = Router();

// GraphQL query to get all ratings for a product
const GET_PRODUCT_RATINGS = `
  query GetProductRatings($productId: ID!) {
    ratings(where: { product: { id: { equals: $productId } } }) {
      value
    }
  }
`;

// GraphQL query to get all ratings for a post
const GET_POST_RATINGS = `
  query GetPostRatings($postId: ID!) {
    ratings(where: { post: { id: { equals: $postId } } }) {
      value
    }
  }
`;

router.get("/", async (req: Request, res: Response) => {
  const { productId, postId } = req.query as {
    productId?: string;
    postId?: string;
  };

  if (!productId && !postId) {
    return res.status(400).json({ error: "productId or postId is required" });
  }

  try {
    let ratingsData;
    if (productId) {
      ratingsData = await graphqlRequest(GET_PRODUCT_RATINGS, { productId });
    } else {
      ratingsData = await graphqlRequest(GET_POST_RATINGS, { postId });
    }

    const ratings = ratingsData.ratings?.map((r: { value: number }) => r.value) || [];
    const average = ratings.length
      ? ratings.reduce((sum: number, v: number) => sum + v, 0) / ratings.length
      : null;

    res.json({ average, count: ratings.length });
  } catch (err) {
    console.error("Error calculating average rating:", err);
    res.status(500).json({ error: "Failed to calculate average rating" });
  }
});

export default router;
