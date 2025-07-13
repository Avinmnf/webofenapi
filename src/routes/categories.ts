import express from 'express';
import fetch from 'node-fetch';

const router = express.Router();

const GRAPHQL_URL = process.env.NEXT_PUBLIC_GRAPHQL_URL!;
if (!GRAPHQL_URL) throw new Error('Environment variable NEXT_PUBLIC_GRAPHQL_URL is not defined');

router.get('/', async (req, res) => {
  try {
    const {
      title,
      slug,
      isDeleted,
      limit = '20',
      skip = '0',
      sort = 'createdAt',
      order = 'desc',
    } = req.query;

    // Build GraphQL filters
    const filters: any = {};
    if (title) filters.title = { contains: title as string, mode: 'insensitive' };
    if (slug) filters.slug = { equals: slug as string };
    if (typeof isDeleted !== 'undefined') filters.isDeleted = { equals: isDeleted === 'true' };

    const take = Math.min(parseInt(limit as string, 10) || 20, 100);
    const offset = parseInt(skip as string, 10) || 0;

    const orderBy = [{ [sort as string]: order as string }];

    const query = `
      query Categories($filters: CategoryWhereInput, $take: Int, $skip: Int, $orderBy: [CategoryOrderByInput!]) {
        categoriesCount(where: $filters)
        categories(where: $filters, take: $take, skip: $skip, orderBy: $orderBy) {
          id
          title
          slug
          seoTitle
          seoDescription
          imageUrl
          imageAlt
          canonical
          createdAt
        }
      }
    `;

    const variables = { filters, take, skip: offset, orderBy };

    const response = await fetch(GRAPHQL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables }),
    });

    const data = await response.json();

    if (data.errors) {
      return res.status(500).json({ message: 'GraphQL Error', errors: data.errors });
    }

    return res.json({
      total: data.data.categoriesCount,
      categories: data.data.categories,
    });
  } catch (error) {
    console.error('Failed to fetch categories:', error);
    return res.status(500).json({ error: 'Failed to fetch categories' });
  }
});

export default router;
