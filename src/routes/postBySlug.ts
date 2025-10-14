import express from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

let JSDOM: any;
try {
  JSDOM = require("jsdom").JSDOM;
} catch (error) {
  console.warn("jsdom not installed, TOC functionality will be disabled");
}

type TOCItem = {
  id: string;
  text: string;
  tag: string;
  level: number;
};

type Post = {
  id: string;
  title: string;
  slug: string;
  content: string;
  description?: string;
  imageUrl?: string;
  imageAlt?: string;
  createdAt: string;
  category?: { id: string; title: string };
  tags?: { name: string }[];
  toc?: TOCItem[];
  modifiedContent?: string;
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
  } catch (err) {
    console.error("❌ Invalid slug:", req.params.slug, err);
    return res.status(400).json({ error: "Invalid slug" });
  }
  const query = `
    query PostBySlug($slug: String!) {
      posts(where: { slug: { equals: $slug } }) {
        id
        title
        slug
        content
        description
        imageUrl
        imageAlt
        createdAt
        category { id title }
        tags { name }
        relatedCategories {
          id
          title
          products {
            id
            title
            slug
            imageUrl
          }
        }
      }
    }
  `;

  try {
    const data = await graphqlRequest(query, { slug });
    console.log(data)
    const postData = data?.posts?.[0];

    if (!postData) {
      console.warn("⚠️ No post found for slug:", slug);
      return res.status(404).json({ error: "Post not found" });
    }

    // پردازش محتوای HTML و تولید TOC
    const { toc, modifiedContent } = processHTMLContent(postData.content || "");

    const post: Post = {
      ...postData,
      toc,
      modifiedContent,
    };

    res.json({ post });
  } catch (error: any) {
    console.error(
      "❌ Server error fetching post by slug:",
      error.message,
      error.stack
    );
    res
      .status(500)
      .json({ error: "Failed to fetch post", details: error.message });
  }
});

export default router;
