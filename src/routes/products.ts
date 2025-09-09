import express from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

router.get("/", async (req, res) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 10;
  const skip = (page - 1) * limit;

  try {
    const query = `
      query GetPaginatedProducts($skip: Int!, $take: Int!) {
        products(
          where: { status: { equals: "published" } }
          orderBy: { createdAt: desc }
          skip: $skip
          take: $take
        ) {
          id
          title
          slug
          description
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
              id
              value
              attribute { id name }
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
              inputFields {
              label
              fieldType
              required 
              }
          }
        }
      }
    `;

    const variables = { skip, take: limit };
    const data = await graphqlRequest(query, variables);
    const rawProducts = data.products || [];

    const products = rawProducts.map((product: any) => ({
      ...product,
      variants: product.variants.map((variant: any) => {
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
          id: variant.id,
          stock,
          price,
          attributes: variant.attributeValues.map((av: any) => ({
            attribute: av.attribute.name,
            value: av.value,
          })),
        };
      }),
    }));

    res.json({ products });
  } catch (error) {
    console.error("❌ Failed to fetch paginated products:", error);
    res.status(500).json({ error: "Server error fetching paginated products" });
  }
});

export default router;
