import express from 'express';
import { graphqlRequest } from '../../lib/graphqlClient';
const router = express.Router();

router.get('/', async (req, res) => {
  try {
    // Extract and parse query parameters with defaults
    const {
      status = 'published',
      category,
      tag,
      limit = '10',
      skip = '0',
      sort = 'createdAt',
      order = 'desc',
    } = req.query;

    // Convert limit and skip to numbers safely
    const take = Math.min(parseInt(limit as string, 10) || 10, 100);
    const offset = parseInt(skip as string, 10) || 0;

    // Build GraphQL filters based on query params
    const filters: any = {};
    if (status) filters.status = { equals: status };
    if (category) filters.category = { id: { equals: category } };
    if (tag) filters.tags_some = { name: { equals: tag } };

    // Build orderBy array for sorting
    const orderBy = [{ [sort as string]: order as string }];

    // GraphQL query with variables for filters, pagination, sorting
    const query = `
      query Posts($filters: PostWhereInput, $take: Int, $skip: Int, $orderBy: [PostOrderByInput!]) {
        postsCount(where: $filters)
        posts(where: $filters, take: $take, skip: $skip, orderBy: $orderBy) {
          id
          title
          slug
          imageUrl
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

    const variables = {
      filters,
      take,
      skip: offset,
      orderBy,
    };

    // Fetch data from Keystone
    const data = await graphqlRequest(query, variables);

    // Return posts with total count for pagination
    res.json({
      total: data.postsCount,
      posts: data.posts,
    });
  } catch (error) {
    console.error('Failed to fetch posts:', error);
    res.status(500).json({ error: 'Failed to fetch posts' });
  }
});

export default router;
