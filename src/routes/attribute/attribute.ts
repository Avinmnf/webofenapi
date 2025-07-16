import express, { Request, Response } from 'express';
import { graphqlRequest } from '../../../lib/graphqlClient';

const router = express.Router();

router.post('/', async (req: Request, res: Response) => {
  const { name, categoryIds } = req.body;

  if (!name || !categoryIds || !Array.isArray(categoryIds) || categoryIds.length === 0) {
    return res.status(400).json({ error: 'name and categoryIds (non-empty array) are required' });
  }

  const categoryId = categoryIds[0]; // only support single-category logic

  const checkQuery = `
    query FindAttributeByNameInCategory($name: String!, $categoryId: ID!) {
      productCategory(where: { id: $categoryId }) {
        attributes(where: { name: { equals: $name } }) {
          id
          name
          categories { id title }
        }
      }
    }
  `;

  try {
    const checkData = await graphqlRequest(checkQuery, { name, categoryId });
    const existingAttrs = checkData?.productCategory?.attributes || [];

    if (existingAttrs.length > 0) {
      return res.status(200).json(existingAttrs[0]);
    }

    const createMutation = `
      mutation CreateAttribute($name: String!, $categoryId: ID!) {
        createAttribute(data: {
          name: $name,
          categories: { connect: { id: $categoryId } }
        }) {
          id
          name
          categories { id title }
        }
      }
    `;

    const createData = await graphqlRequest(createMutation, { name, categoryId });
    return res.status(201).json(createData.createAttribute);
  } catch (error) {
    return res.status(500).json({ error: (error as Error).message });
  }
});

export default router;
