import express from "express";
import { graphqlRequest } from "../../lib/graphqlClient";

const router = express.Router();

router.get("/", async (req, res) => {
  try {
    // Extract query parameters with defaults
    const {
      status = "published",
      category,
      tag,
      limit = "10",
      skip = "0",
      sort = "createdAt",
      order = "desc",
      search,
    } = req.query;

    const take = Math.min(parseInt(limit as string, 10) || 10, 100);
    const offset = parseInt(skip as string, 10) || 0;

    // Build filters safely using AND/OR
    const filters: any = { AND: [] };

    // Status filter
    if (status) filters.AND.push({ status: { equals: String(status) } });

    // Category filter
    if (category) filters.AND.push({ category: { id: { equals: String(category) } } });

    // Tag filter - FIXED: Use correct relationship filter syntax
    if (tag) {
      filters.AND.push({ 
        tags: { 
          some: { 
            name: { equals: String(tag) } 
          } 
        } 
      });
    }

    // Search filter - FIXED: Use correct relationship filter syntax
    if (search && typeof search === "string" && search.trim() !== "") {
      const q = search.trim();
      filters.AND.push({
        OR: [
          { title: { contains: q, mode: "insensitive" } },
          { description: { contains: q, mode: "insensitive" } },
          { category: { title: { contains: q, mode: "insensitive" } } },
          // FIXED: Use correct tags relationship filter
          { tags: { some: { name: { contains: q, mode: "insensitive" } } } },
        ],
      });
    }

    // If no AND conditions, remove the AND array
    if (filters.AND.length === 0) {
      delete filters.AND;
    }

    // Order by
    const orderBy = [{ [String(sort)]: String(order) }];

    // GraphQL query
    const query = `
      query Posts($filters: PostWhereInput, $orderBy: [PostOrderByInput!]) {
        postsCount(where: $filters)
        posts(where: $filters, orderBy: $orderBy) {
          id
          title
          slug
          imageUrl
          videoUrl
          imageAlt
          description
          content
          createdAt
          category {
            id
            title
          }
          tags {
            name
          }
        }
      }
    `;

    const variables = { filters, orderBy };

    const data = await graphqlRequest(query, variables);

    // Safety check
    const postsArray = Array.isArray(data.posts) ? data.posts : [];
    const postsLimited = postsArray.slice(offset, offset + take);

    res.json({
      total: data.postsCount ?? 0,
      posts: postsLimited,
    });
  } catch (error) {
    console.error("Failed to fetch posts:", error);
    res.status(500).json({ error: "Failed to fetch posts" });
  }
});

export default router;