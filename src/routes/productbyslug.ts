import express from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

type Variant = {
  id: string;
  attributeValues: { value: string; attribute: { name: string } }[];
  prices: { amount: number; priceType: string; createdAt: string }[];
  stockTransactions: { quantity: number; type: string }[];
  ratings?: { value: number }[];
  _ratingsMeta?: { count: number };
  stock: number;
  price: number;
  ratingsCount: number;
  ratingsValues: number[];
};

type Product = {
  id: string;
  title: string;
  slug: string;
  description: string;
  content: string;
  imageUrl?: string;
  galleryUrls?: string[];
  createdAt: string;
  category: { id: string; title: string };
  variants: Variant[];
};

router.get("/:slug", async (req, res) => {
  let slug: string;

  try {
    slug = decodeURIComponent(req.params.slug);
    console.log("📌 Decoded slug:", slug);
  } catch (err) {
    console.error("❌ Invalid slug, failed to decode:", req.params.slug, err);
    return res.status(400).json({ error: "Invalid slug" });
  }

  try {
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
    console.log("➡️ Sending GraphQL request with variables:", variables);

    const data = await graphqlRequest(query, variables);
    const productData = data?.products?.[0];

    if (!productData) {
      console.warn("⚠️ No product found for slug:", slug);
      return res.status(404).json({ error: "Product not found" });
    }

    const variants: Variant[] = (productData.variants || []).map((v: any) => {
      const stock: number = Array.isArray(v.stockTransactions)
        ? v.stockTransactions.reduce((sum: number, tx: any) => sum + (tx.quantity ?? 0), 0)
        : 0;

      const price: number =
        Array.isArray(v.prices)
          ? v.prices
              .filter((p: any) => p.priceType === "regular")
              .sort((a: any, b: any) => (b.createdAt || "").localeCompare(a.createdAt || ""))
              .map((p: any) => p.amount ?? 0)[0] ?? 0
          : 0;

      const ratingsCount: number = v._ratingsMeta?.count ?? 0;
      const ratingsValues: number[] = Array.isArray(v.ratings)
        ? v.ratings.map((r: any) => r.value ?? 0)
        : [];

      return {
        ...v,
        stock,
        price,
        ratingsCount,
        ratingsValues,
      };
    });

    const product: Product = {
      ...productData,
      variants,
    };

    return res.json({ product });
  } catch (err: any) {
    console.error("❌ Server error fetching product by slug:", err.message, err.stack);
    return res.status(500).json({ error: "Server error fetching product", details: err.message });
  }
});

export default router;
