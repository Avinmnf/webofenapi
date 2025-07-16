// routes/product-category/categories.ts
import express, { Request, Response } from 'express';
const router = express.Router();

const GRAPHQL_URL = process.env.NEXT_PUBLIC_GRAPHQL_URL;
if (!GRAPHQL_URL) {
  throw new Error('Environment variable NEXT_PUBLIC_GRAPHQL_URL is not defined');
}

router.get('/', async (_req: Request, res: Response) => {
  const query = `
    query {
      productCategories {
        id
        title
        slug
        description
        seoDescription
        imageUrl
        content
        attributes {
          id
          name
          values {
            id
            value
          }
        }
      }
    }
  `;

  try {
    const response = await fetch(GRAPHQL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    });

    const json = await response.json();

    if (json.errors) {
      return res.status(500).json({ success: false, error: json.errors[0].message });
    }

    return res.status(200).json({ categories: json.data.productCategories });
  } catch (error) {
    return res.status(500).json({ success: false, error: 'Failed to fetch categories' });
  }
});

router.post('/', async (req: Request, res: Response) => {
  const { id, title, slug, seoTitle, description, seoDescription, imageUrl, attributes, content } = req.body;

  if (!title || !slug) {
    return res.status(400).json({ success: false, error: 'Title and slug are required' });
  }

  try {
    console.log('Received data:', { id, title, slug, description, seoDescription, imageUrl, content, attributes });

    if (id) {
      // UPDATE FLOW
      const updateCategoryMutation = `
        mutation UpdateCategory($id: ID!, $data: ProductCategoryUpdateInput!) {
          updateProductCategory(where: { id: $id }, data: $data) {
            id
            title
          }
        }
      `;

      const updateRes = await fetch(GRAPHQL_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: updateCategoryMutation,
          variables: {
            id,
            data: {
              title,
              slug,
              seoTitle,
              description,
              seoDescription,
              imageUrl,
              content,
            },
          },
        }),
      });

      const updateJson = await updateRes.json();
      if (updateJson.errors) {
        return res.status(400).json({ success: false, error: updateJson.errors[0].message });
      }

      const fetchAttrsQuery = `
        query GetCategoryAttributes($id: ID!) {
          productCategory(where: { id: $id }) {
            attributes {
              id
              name
              values {
                id
                value
              }
            }
          }
        }
      `;

      const attrsRes = await fetch(GRAPHQL_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: fetchAttrsQuery,
          variables: { id },
        }),
      });

      const attrsJson = await attrsRes.json();
      if (attrsJson.errors) {
        return res.status(400).json({ success: false, error: attrsJson.errors[0].message });
      }

      const existingAttrs = attrsJson.data.productCategory.attributes;

      function findAttrByName(name: string) {
        return existingAttrs.find((a: any) => a.name.toLowerCase() === name.toLowerCase());
      }

      for (const existingAttr of existingAttrs) {
        if (!attributes.some((a: any) => a.name.toLowerCase() === existingAttr.name.toLowerCase())) {
          const deleteAttrMutation = `
            mutation DeleteAttribute($id: ID!) {
              deleteAttribute(where: { id: $id }) {
                id
              }
            }
          `;
          await fetch(GRAPHQL_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              query: deleteAttrMutation,
              variables: { id: existingAttr.id },
            }),
          });
        }
      }

      for (const attr of attributes) {
        const existingAttr = findAttrByName(attr.name);

        if (existingAttr) {
          for (const existingValue of existingAttr.values) {
            if (!attr.values.includes(existingValue.value)) {
              const deleteValueMutation = `
                mutation DeleteAttributeValue($id: ID!) {
                  deleteAttributeValue(where: { id: $id }) {
                    id
                  }
                }
              `;
              await fetch(GRAPHQL_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  query: deleteValueMutation,
                  variables: { id: existingValue.id },
                }),
              });
            }
          }

          for (const val of attr.values) {
            if (!existingAttr.values.some((v: any) => v.value.toLowerCase() === val.toLowerCase())) {
              const createValueMutation = `
                mutation CreateAttributeValue($value: String!, $attributeId: ID!, $categoryId: ID!) {
                  createAttributeValue(data: {
                    value: $value,
                    attribute: { connect: { id: $attributeId } },
                    categories: { connect: { id: $categoryId } }
                  }) {
                    id
                  }
                }
              `;
              await fetch(GRAPHQL_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  query: createValueMutation,
                  variables: {
                    value: val,
                    attributeId: existingAttr.id,
                    categoryId: id,
                  },
                }),
              });
            }
          }
        } else {
          const createAttrMutation = `
            mutation CreateAttribute($name: String!, $categoryId: ID!) {
              createAttribute(data: {
                name: $name,
                categories: { connect: { id: $categoryId } }
              }) {
                id
                name
              }
            }
          `;
          const createAttrRes = await fetch(GRAPHQL_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              query: createAttrMutation,
              variables: { name: attr.name, categoryId: id },
            }),
          });
          const createAttrJson = await createAttrRes.json();
          if (createAttrJson.errors) {
            return res.status(400).json({ success: false, error: createAttrJson.errors[0].message });
          }

          const newAttrId = createAttrJson.data.createAttribute.id;

          for (const val of attr.values) {
            const createValueMutation = `
              mutation CreateAttributeValue($value: String!, $attributeId: ID!, $categoryId: ID!) {
                createAttributeValue(data: {
                  value: $value,
                  attribute: { connect: { id: $attributeId } },
                  categories: { connect: { id: $categoryId } }
                }) {
                  id
                }
              }
            `;
            await fetch(GRAPHQL_URL, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                query: createValueMutation,
                variables: {
                  value: val,
                  attributeId: newAttrId,
                  categoryId: id,
                },
              }),
            });
          }
        }
      }

      return res.status(200).json({ success: true, message: 'Category updated successfully' });
    } else {
      // CREATE FLOW
      const categoryMutation = `
        mutation CreateCategory($data: ProductCategoryCreateInput!) {
          createProductCategory(data: $data) {
            id
            title
          }
        }
      `;

      const categoryRes = await fetch(GRAPHQL_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: categoryMutation,
          variables: {
            data: {
              title,
              slug,
              seoTitle,
              description,
              seoDescription,
              imageUrl,
              content,
            },
          },
        }),
      });

      const { data, errors } = await categoryRes.json();
      if (errors) return res.status(400).json({ success: false, error: errors[0].message });

      const categoryId = data.createProductCategory.id;

      if (attributes?.length) {
        for (const attr of attributes) {
          const attrMutation = `
            mutation CreateAttribute($name: String!, $categoryId: ID!) {
              createAttribute(data: {
                name: $name,
                categories: { connect: { id: $categoryId } }
              }) {
                id
                name
              }
            }
          `;

          const attrRes = await fetch(GRAPHQL_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              query: attrMutation,
              variables: {
                name: attr.name,
                categoryId,
              },
            }),
          });

          const attrData = await attrRes.json();
          if (attrData.errors) throw new Error(attrData.errors[0].message);

          const attrId = attrData.data.createAttribute.id;

          for (const value of attr.values) {
            const valueMutation = `
              mutation CreateAttributeValue($value: String!, $attributeId: ID!, $categoryId: ID!) {
                createAttributeValue(data: {
                  value: $value,
                  attribute: { connect: { id: $attributeId } },
                  categories: { connect: { id: $categoryId } }
                }) {
                  id
                }
              }
            `;

            const valueRes = await fetch(GRAPHQL_URL, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                query: valueMutation,
                variables: {
                  value,
                  attributeId: attrId,
                  categoryId,
                },
              }),
            });

            const valueData = await valueRes.json();
            if (valueData.errors) throw new Error(valueData.errors[0].message);
          }
        }
      }

      return res.status(201).json({ success: true, message: 'Category created successfully' });
    }
  } catch (err: any) {
    return res.status(500).json({
      success: false,
      error: err instanceof Error ? err.message : 'Unknown server error',
    });
  }
});

export default router;
