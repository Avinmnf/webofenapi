import express from "express";
import { graphqlRequest } from "../../lib/graphqlClient";
import { JSDOM } from "jsdom";
const router = express.Router();

type Variant = {
  id: string;
  attributeValues: { value: string; attribute: { name: string } }[];
  prices: { amount: number; priceType: string; createdAt: string }[];
  stockTransactions: { quantity: number; type: string }[];
  stock: number;
  price: number;
};
type TOCItem = {
  id: string;
  text: string;
  tag: string;
  level: number;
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
  toc?: { id: string; text: string; tag: string }[]; // فهرست مطالب
};
function generateTOCFromHTML(htmlContent: string): TOCItem[] {
  try {
    if (!htmlContent || typeof htmlContent !== 'string') {
      return [];
    }

    const dom = new JSDOM(htmlContent);
    const document = dom.window.document;
    const headings = document.querySelectorAll('h1, h2, h3, h4, h5, h6');
    
    const toc: TOCItem[] = [];
    let idCounter = 1;

    headings.forEach((heading, index) => {
      // ایجاد ID اگر وجود ندارد
      if (!heading.id) {
        heading.id = `heading-${idCounter++}`;
      }

      const tag = heading.tagName.toLowerCase();
      const level = parseInt(tag.substring(1));
      const text = heading.textContent?.trim() || '';

      toc.push({
        id: heading.id,
        text: text,
        tag: tag,
        level: level
      });
    });

    return toc;
  } catch (error) {
    console.error('Error generating TOC:', error);
    return [];
  }
}
router.get("/:slug", async (req, res) => {
  let slug: string;

  try {
    slug = decodeURIComponent(req.params.slug);
    console.log("📌 Decoded slug:", slug);
  } catch (err) {
    console.error("❌ Invalid slug:", req.params.slug, err);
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
          category { id title }
          variants {
            id
            attributeValues { value attribute { name } }
            prices { amount priceType createdAt }
            stockTransactions { quantity type }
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

    const toc = generateTOCFromHTML(productData.content || '');
    console.log("📋 Generated TOC with", toc.length, "items");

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

      return { ...v, stock, price };
    });

    const product: Product = { 
      ...productData, 
      variants,
      toc // اضافه کردن TOC به محصول
    };
    console.log("✅ Product response:", JSON.stringify(product, null, 2));
    return res.json({ product });
  } catch (err: any) {
    console.error("❌ Server error fetching product by slug:", err.message, err.stack);
    return res.status(500).json({
      error: "Server error fetching product",
      details: err.message,
    });
  }
});

export default router;
