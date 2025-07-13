// routes/sliders.ts
import express from 'express';
import { graphqlRequest } from '../../lib/graphqlClient';

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const query = `
      query {
        sliders(orderBy: { priority: asc }) {
          id
          title
          imageUrl
          link
          priority
        }
      }
    `;

    const data = await graphqlRequest(query);
    res.json({ sliders: data.sliders });
  } catch (err) {
    console.error('Failed to fetch sliders:', err);
    res.status(500).json({ error: 'Failed to fetch sliders' });
  }
});

router.post('/', async (req, res) => {
  const { title, imageUrl = '', link = '', priority = 0 } = req.body;

  if (!title) {
    return res.status(400).json({ message: 'Title is required' });
  }

  const mutation = `
    mutation CreateSlider($data: SliderCreateInput!) {
      createSlider(data: $data) {
        id
        title
        imageUrl
        link
        priority
      }
    }
  `;

  const variables = {
    data: { title, imageUrl, link, priority },
  };

  try {
    const data = await graphqlRequest(mutation, variables);
    res.status(201).json(data.createSlider);
  } catch (err) {
    console.error('Create slider failed:', err);
    res.status(500).json({ error: 'Create slider failed' });
  }
});

router.patch('/', async (req, res) => {
  const { id, title, imageUrl, link, priority } = req.body;

  if (!id) {
    return res.status(400).json({ message: 'ID is required' });
  }

  const mutation = `
    mutation UpdateSlider($id: ID!, $data: SliderUpdateInput!) {
      updateSlider(where: { id: $id }, data: $data) {
        id
        title
        imageUrl
        link
        priority
      }
    }
  `;

  const variables = {
    id,
    data: { title, imageUrl, link, priority },
  };

  try {
    const data = await graphqlRequest(mutation, variables);
    res.status(200).json(data.updateSlider);
  } catch (err) {
    console.error('Update slider failed:', err);
    res.status(500).json({ error: 'Update slider failed' });
  }
});

router.delete('/', async (req, res) => {
  const { id } = req.query;
  if (!id) return res.status(400).json({ message: 'ID is required' });

  const mutation = `
    mutation DeleteSlider($id: ID!) {
      deleteSlider(where: { id: $id }) {
        id
      }
    }
  `;

  try {
    const data = await graphqlRequest(mutation, { id });
    res.status(200).json({ message: 'Slider deleted', id: data.deleteSlider.id });
  } catch (err) {
    console.error('Delete slider failed:', err);
    res.status(500).json({ error: 'Delete slider failed' });
  }
});

export default router;
