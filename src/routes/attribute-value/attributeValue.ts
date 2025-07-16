import express, { Request, Response } from 'express';
import { graphqlRequest } from '../../../lib/graphqlClient';
const router = express.Router();

router.post('/', async (req: Request, res: Response) => {
  const { value, attributeId, categoryId } = req.body;

  if (!value || !attributeId || !categoryId) {
    return res.status(400).json({ error: 'value, attributeId, and categoryId are required' });
  }

  const checkQuery = `
    query CheckAttributeValue($value: String!, $attributeId: ID!) {
      attributeValues(
        where: {
          value: { equals: $value }
          attribute: { id: { equals: $attributeId } }
        }
      ) {
        id
        value
        categories { id }
      }
    }
  `;

  try {
    const checkData = await graphqlRequest(checkQuery, { value, attributeId });
    const existing = checkData?.attributeValues || [];

    const alreadyExists = existing.some((val: any) =>
      val.categories.some((cat: any) => cat.id === categoryId)
    );

    if (alreadyExists) {
      return res.status(200).json({ message: 'Already exists', existing: true });
    }

    const createMutation = `
      mutation CreateValue($value: String!, $attributeId: ID!, $categoryId: ID!) {
        createAttributeValue(data: {
          value: $value,
          attribute: { connect: { id: $attributeId } },
          categories: { connect: { id: $categoryId } }
        }) {
          id
          value
          attribute { id name }
          categories { id title }
        }
      }
    `;

    const createData = await graphqlRequest(createMutation, { value, attributeId, categoryId });
    return res.status(201).json(createData.createAttributeValue);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.delete('/', async (req: Request, res: Response) => {
  const { id } = req.body;
  if (!id) return res.status(400).json({ error: 'AttributeValue ID is required' });

  const mutation = `
    mutation DeleteAttributeValue($id: ID!) {
      deleteAttributeValue(where: { id: $id }) {
        id
      }
    }
  `;

  try {
    const data = await graphqlRequest(mutation, { id });
    return res.status(200).json({ success: true, data: data.deleteAttributeValue });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
