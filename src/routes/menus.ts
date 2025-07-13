import express from 'express';
import fetch from 'node-fetch';

const router = express.Router();

const GRAPHQL_URL = process.env.NEXT_PUBLIC_GRAPHQL_URL!;
if (!GRAPHQL_URL) throw new Error('GRAPHQL_URL not defined');

router.get('/', async (req, res) => {
  try {
    const { parentId, title } = req.query;

    const filters: any = {};
    if (parentId) filters.parent = { id: { equals: parentId as string } };
    if (title) filters.title = { contains: title as string, mode: 'insensitive' };

    const query = `
      query Menus($where: MenuWhereInput, $orderBy: [MenuOrderByInput!]) {
        menus(where: $where, orderBy: $orderBy) {
          id
          title
          link
          priority
          parent {
            id
            title
          }
        }
      }
    `;

    const variables = {
      where: filters,
      orderBy: [{ priority: 'asc' }],
    };

    const response = await fetch(GRAPHQL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables }),
    });

    const data = await response.json();

    if (data.errors) {
      console.error('GraphQL Error:', data.errors);
      return res.status(500).json({ message: 'GraphQL error', errors: data.errors });
    }

    return res.status(200).json({ menus: data.data.menus });
  } catch (error) {
    console.error('Failed to fetch menus:', error);
    return res.status(500).json({ message: 'Failed to fetch menus' });
  }
});

export default router;
