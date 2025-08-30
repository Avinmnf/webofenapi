import express from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

router.get("/:slug", async (req, res) => {
  try {
    const slug = decodeURIComponent(req.params.slug);
    console.log("Fetching product by slug:", slug);

    const query = `
      query ProductBySlug($slug: String!) {
        products(where: { slug: { equals: $slug } }) {
          id
          title
          slug
          description
          content
          imageUrl
          galleryUrls
          createdAt
          category {
            id
            title
          }
          variants {
            id
            attributeValues {
              value
              attribute {
                name
              }
            }
            prices {
              amount
              priceType
              createdAt
            }
            stockTransactions {
              quantity
              type
            }
            ratings {
            value
          }
          _ratingsMeta {
            count
          }
          }
        }
      }
    `;

    const variables = { slug };

    const data = await graphqlRequest(query, variables);
    const product = data.products?.[0];

    if (!product) {
      return res.status(404).json({ error: "Product not found" });
    }

    // Calculate stock and price
    const variants = product.variants.map((variant: any) => {
      const stock =
        variant.stockTransactions?.reduce(
          (sum: number, tx: any) => sum + tx.quantity,
          0
        ) || 0;
      const price =
        variant.prices
          ?.filter((p: any) => p.priceType === "regular")
          .sort((a: any, b: any) => b.createdAt.localeCompare(a.createdAt))[0]
          ?.amount || 0;

      return {
        ...variant,
        stock,
        price,
      };
    });

    return res.json({
      product: {
        ...product,
        variants,
      },
    });
  } catch (err) {
    console.error("❌ Error in /productbyslug/:slug:", err);
    return res.status(500).json({ error: "Server error fetching product" });
  }
});

export default router;
