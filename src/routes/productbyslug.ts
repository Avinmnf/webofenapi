import express from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

// استفاده از require برای jsdom
let JSDOM: any;
try {
  JSDOM = require("jsdom").JSDOM;
} catch (error) {
  console.warn("jsdom not installed, TOC functionality will be disabled");
}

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
  seoDescription?: string;
  seoTitle?: string;
  content: string;
  imageUrl?: string;
  videoUrl?: string;
  galleryUrls?: string[];
  createdAt: string;
  category: { id: string; title: string };
  variants: Variant[];
  toc?: TOCItem[];
  modifiedContent?: string; // محتوای修改 شده با IDها
};

// تابع برای پاکسازی HTML و حذف تگ‌های اضافی
function cleanHTMLContent(htmlContent: string): string {
  try {
    if (!htmlContent || typeof htmlContent !== "string") {
      return htmlContent;
    }

    // حذف تگ‌های html و body
    let cleanedContent = htmlContent
      .replace(/<html[^>]*>/gi, "")
      .replace(/<\/html>/gi, "")
      .replace(/<body[^>]*>/gi, "")
      .replace(/<\/body>/gi, "")
      .replace(/<head[^>]*>[\s\S]*?<\/head>/gi, "");

    // حذف style و class از تمام تگ‌ها
    cleanedContent = cleanedContent.replace(
      /(<[^>]+)( style="[^"]*"| class="[^"]*")/gi,
      "$1"
    );

    // حذف style و class به صورت تکی
    cleanedContent = cleanedContent
      .replace(/\s+style="[^"]*"/gi, "")
      .replace(/\s+class="[^"]*"/gi, "");

    return cleanedContent.trim();
  } catch (error) {
    console.error("Error cleaning HTML content:", error);
    return htmlContent;
  }
}
function generateIdFromText(text: string): string {
  if (!text || typeof text !== "string") {
    return `heading-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  // حذف کاراکترهای غیرمجاز و ایجاد ID مناسب
  let id = text
    .toLowerCase()
    // حذف تگ‌های HTML
    .replace(/<[^>]*>/g, "")
    // حذف کاراکترهای غیرمجاز
    .replace(/[^\w\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\s-]/g, "")
    // جایگزینی فاصله‌ها و underline با خط تیره
    .replace(/[\s_]+/g, "-")
    // حذف خط تیره از ابتدا و انتها
    .replace(/^-+|-+$/g, "")
    // محدود کردن طول
    .substring(0, 50);

  // اگر ID خالی شد، یک ID تصادفی ایجاد کنیم
  if (!id) {
    id = `heading-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  return id;
}
// تابع برای پردازش HTML با regex (بدون نیاز به jsdom)
function processHTMLContent(htmlContent: string): {
  toc: TOCItem[];
  modifiedContent: string;
} {
  try {
    if (!htmlContent || typeof htmlContent !== "string") {
      return { toc: [], modifiedContent: htmlContent };
    }

    const toc: TOCItem[] = [];
    let modifiedContent = htmlContent;
    let idCounter = 1;

    // regex برای پیدا کردن heading ها
    const headingRegex = /<h([1-6])([^>]*)>([^<]*)<\/h\1>/gi;
    const matches = [];
    let match;

    // پیدا کردن تمام matches
    while ((match = headingRegex.exec(htmlContent)) !== null) {
      matches.push(match);
    }

    // پردازش matches از آخر به اول تا indexes به هم نخوره
    for (let i = matches.length - 1; i >= 0; i--) {
      const [fullMatch, level, attributes, text] = matches[i];
      const trimmedText = text.trim();

      if (!trimmedText) continue;

      // بررسی اگر id وجود دارد
      const existingIdMatch = attributes.match(/id=["']([^"']+)["']/i);
      let id = existingIdMatch ? existingIdMatch[1] : "";

      // اگر id وجود ندارد، ایجاد کنیم
      if (!id) {
        id = generateIdFromText(trimmedText) || `heading-${idCounter++}`;

        // اضافه کردن id به تگ (با حذف style و class موجود)
        let cleanAttributes = attributes
          .replace(/\s+style="[^"]*"/gi, "")
          .replace(/\s+class="[^"]*"/gi, "")
          .trim();

        if (cleanAttributes) {
          cleanAttributes = ` ${cleanAttributes} id="${id}"`;
        } else {
          cleanAttributes = ` id="${id}"`;
        }

        const newTag = `<h${level}${cleanAttributes}>${text}</h${level}>`;
        modifiedContent =
          modifiedContent.substring(0, matches[i].index) +
          newTag +
          modifiedContent.substring(matches[i].index + fullMatch.length);
      } else {
        // اگر id وجود دارد، فقط style و class رو حذف کنیم
        const cleanAttributes = attributes
          .replace(/\s+style="[^"]*"/gi, "")
          .replace(/\s+class="[^"]*"/gi, "")
          .trim();

        const newTag = `<h${level}${
          cleanAttributes ? " " + cleanAttributes : ""
        }>${text}</h${level}>`;
        modifiedContent =
          modifiedContent.substring(0, matches[i].index) +
          newTag +
          modifiedContent.substring(matches[i].index + fullMatch.length);
      }

      // اضافه کردن به TOC
      toc.unshift({
        id: id,
        text: trimmedText,
        tag: `h${level}`,
        level: parseInt(level),
      });
    }

    // پاکسازی نهایی محتوا
    const finalContent = cleanHTMLContent(modifiedContent);

    return { toc: toc.reverse(), modifiedContent: finalContent };
  } catch (error) {
    console.error("Error processing HTML content with regex:", error);
    return { toc: [], modifiedContent: htmlContent };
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
          seoDescription
          seoTitle
          content
          imageUrl
          videoUrl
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

    // پردازش محتوای HTML و تولید TOC
    const { toc, modifiedContent } = processHTMLContent(
      productData.content || ""
    );
    console.log("📋 Generated TOC with", toc.length, "items");

    const variants: Variant[] = (productData.variants || []).map((v: any) => {
      const stock: number = Array.isArray(v.stockTransactions)
        ? v.stockTransactions.reduce(
            (sum: number, tx: any) => sum + (tx.quantity ?? 0),
            0
          )
        : 0;

      const price: number = Array.isArray(v.prices)
        ? v.prices
            .filter((p: any) => p.priceType === "regular")
            .sort((a: any, b: any) =>
              (b.createdAt || "").localeCompare(a.createdAt || "")
            )
            .map((p: any) => p.amount ?? 0)[0] ?? 0
        : 0;

      return { ...v, stock, price };
    });

    const product: Product = {
      ...productData,
      variants,
      toc,
      modifiedContent, // محتوای修改 شده با IDها
    };

    console.log("✅ Product response with TOC and modified content");
    return res.json({ product });
  } catch (err: any) {
    console.error(
      "❌ Server error fetching product by slug:",
      err.message,
      err.stack
    );
    return res.status(500).json({
      error: "Server error fetching product",
      details: err.message,
    });
  }
});

export default router;
