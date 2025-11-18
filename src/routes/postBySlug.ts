import express from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

let JSDOM: any;
try {
  JSDOM = require("jsdom").JSDOM;
} catch (error) {
  console.warn("⚠️ jsdom not installed, TOC functionality will be disabled");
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
  seoDescription?: string;
  seoTitle?: string;
  imageUrl?: string;
  videoUrl?: string;
  imageAlt?: string;
  createdAt: string;
  category?: { id: string; title: string };
  tags?: { name: string }[];
  toc?: TOCItem[];
  modifiedContent?: string;
};

// ============================
// 🧹 Clean HTML Content
// ============================
function cleanHTMLContent(htmlContent: string): string {
  try {
    if (!htmlContent || typeof htmlContent !== "string") {
      return htmlContent;
    }

    let cleanedContent = htmlContent
      .replace(/<html[^>]*>/gi, "")
      .replace(/<\/html>/gi, "")
      .replace(/<body[^>]*>/gi, "")
      .replace(/<\/body>/gi, "")
      .replace(/<head[^>]*>[\s\S]*?<\/head>/gi, "");

    cleanedContent = cleanedContent.replace(
      /(<[^>]+)( style="[^"]*"| class="[^"]*")/gi,
      "$1"
    );

    cleanedContent = cleanedContent
      .replace(/\s+style="[^"]*"/gi, "")
      .replace(/\s+class="[^"]*"/gi, "");

    return cleanedContent.trim();
  } catch (error) {
    console.error("❌ Error cleaning HTML content:", error);
    return htmlContent;
  }
}

// ============================
// 🆔 Generate ID from heading text
// ============================
function generateIdFromText(text: string): string {
  if (!text || typeof text !== "string") {
    return `heading-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  let id = text
    .toLowerCase()
    .replace(/<[^>]*>/g, "")
    .replace(/[^\w\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .substring(0, 50);

  if (!id) {
    id = `heading-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  return id;
}

// ============================
// 🧾 Process HTML to create TOC
// ============================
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

    const headingRegex = /<h([1-6])([^>]*)>([^<]*)<\/h\1>/gi;
    const matches: any[] = [];
    let match;

    while ((match = headingRegex.exec(htmlContent)) !== null) {
      matches.push(match);
    }

    for (let i = matches.length - 1; i >= 0; i--) {
      const [fullMatch, level, attributes, text] = matches[i];
      const trimmedText = text.trim();
      if (!trimmedText) continue;

      const existingIdMatch = attributes.match(/id=["']([^"']+)["']/i);
      let id = existingIdMatch ? existingIdMatch[1] : "";

      if (!id) {
        id = generateIdFromText(trimmedText) || `heading-${idCounter++}`;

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

      toc.unshift({
        id: id,
        text: trimmedText,
        tag: `h${level}`,
        level: parseInt(level),
      });
    }

    const finalContent = cleanHTMLContent(modifiedContent);
    return { toc: toc.reverse(), modifiedContent: finalContent };
  } catch (error) {
    console.error("❌ Error processing HTML content with regex:", error);
    return { toc: [], modifiedContent: htmlContent };
  }
}

// ============================
// 📄 GET Post by slug
// ============================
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
        seoTitle
        seoDescription
        imageUrl
        videoUrl
        imageAlt
        createdAt
        faqs { question answer id}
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
            videoUrl
          }
        }
      }
    }
  `;

  try {
    console.log("📡 Fetching post with slug:", slug);
    const data = await graphqlRequest(query, { slug });
    console.log("✅ Raw GraphQL response:", data);

    const postData = data?.posts?.[0];
    console.log("📝 Post data extracted:", postData);

    if (!postData) {
      console.warn("⚠️ No post found for slug:", slug);
      return res.status(404).json({ error: "Post not found" });
    }

    const { toc, modifiedContent } = processHTMLContent(postData.content || "");
console.log(postData)
    const post: Post = {
      ...postData,
      toc,
      modifiedContent,
    };

    console.log("✅ Final post object ready to send.");
    res.json({ post });

  } catch (error: any) {
    console.error("❌ Server error fetching post by slug");
    console.error("Message:", error.message);
    console.error("Stack:", error.stack);

    if (error.response) {
      console.error("📥 Response status:", error.response.status);
      console.error("📥 Response data:", error.response.data);
    }

    if (error.errors) {
      console.error("🧭 GraphQL errors:", error.errors);
    }

    res.status(500).json({
      error: "Failed to fetch post",
      details: error.message,
    });
  }
});

export default router;
