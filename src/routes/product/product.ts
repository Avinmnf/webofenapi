// routes/products.ts
import express, { Request, Response } from 'express';
import { graphqlRequest } from '../../../lib/graphqlClient';
const router = express.Router();

type VariantInput = {
  id?: string;
  attributeValueIds: string[];
  price: number;
  stock: number;
};

type ProductInput = {
  id?: string;
  title: string;
  slug?: string;
  description?: string;
  seoTitle?: string;
  seoDescription?: string;
  status: 'draft' | 'published' | 'scheduled';
  categoryId: string;
  variants: VariantInput[];
  initialStocks: number[];
  content: string;
  imageUrl?: string;
  galleryUrls?: string[];
};

// === CREATE or UPDATE ===
router.post('/', async (req: Request, res: Response) => {
  const data: ProductInput = req.body?.data;

  if (!data) return res.status(400).json({ error: 'Missing data in request body' });

  const {
    id,
    title,
    slug,
    description = '',
    seoTitle = '',
    seoDescription = '',
    status,
    categoryId,
    variants,
    initialStocks,
    content,
    imageUrl,
    galleryUrls,
  } = data;

  if (!title || !categoryId || !Array.isArray(variants) || variants.length === 0) {
    return res.status(400).json({ error: 'Missing required fields or empty variants' });
  }

  try {
    const isUpdate = !!id;

    const mutation = isUpdate
      ? `
        mutation UpdateProduct($id: ID!, $data: ProductUpdateInput!) {
          updateProduct(where: { id: $id }, data: $data) { id title }
        }
      `
      : `
        mutation CreateProduct($data: ProductCreateInput!) {
          createProduct(data: $data) { id title }
        }
      `;

    const variables: any = isUpdate
      ? {
          id,
          data: {
            title,
            slug: slug || title.toLowerCase().replace(/\s+/g, '-'),
            description,
            seoTitle,
            seoDescription,
            status,
            category: { connect: { id: categoryId } },
            content,
            imageUrl,
            galleryUrls,
          },
        }
      : {
          data: {
            title,
            slug: slug || title.toLowerCase().replace(/\s+/g, '-'),
            description,
            seoTitle,
            seoDescription,
            status,
            category: { connect: { id: categoryId } },
            content,
            imageUrl,
            galleryUrls,
          },
        };

    const productData = await graphqlRequest(mutation, variables);
    const productId = isUpdate ? id! : productData.createProduct.id;

    for (let i = 0; i < variants.length; i++) {
      const variant = variants[i];
      const stockQty = initialStocks?.[i] ?? variant.stock ?? 0;
      const shouldCreate = !variant.id || !isUpdate;

      const variantMutation = shouldCreate
        ? `
          mutation CreateVariant($data: VariantCreateInput!) {
            createVariant(data: $data) { id }
          }
        `
        : `
          mutation UpdateVariant($id: ID!, $data: VariantUpdateInput!) {
            updateVariant(where: { id: $id }, data: $data) { id }
          }
        `;

      const variantVariables = shouldCreate
        ? {
            data: {
              product: { connect: { id: productId } },
              attributeValues: { connect: variant.attributeValueIds.map(id => ({ id })) },
            },
          }
        : {
            id: variant.id,
            data: {
              attributeValues: { set: variant.attributeValueIds.map(id => ({ id })) },
            },
          };

      const variantData = await graphqlRequest(variantMutation, variantVariables);
      const variantId = shouldCreate ? variantData.createVariant.id : variant.id!;

      // Price
      await graphqlRequest(
        `
        mutation CreatePrice($data: PriceCreateInput!) {
          createPrice(data: $data) { id }
        }
      `,
        {
          data: {
            variant: { connect: { id: variantId } },
            amount: variant.price,
            currency: 'IRR',
            priceType: 'regular',
          },
        }
      );

      // Stock
      if (stockQty > 0) {
        await graphqlRequest(
          `
          mutation CreateStockTransaction($data: StockTransactionCreateInput!) {
            createStockTransaction(data: $data) { id }
          }
        `,
          {
            data: {
              variant: { connect: { id: variantId } },
              quantity: stockQty,
              type: 'adjustment',
            },
          }
        );
      }
    }

    return res.status(isUpdate ? 200 : 201).json({
      success: true,
      message: `Product and variants ${isUpdate ? 'updated' : 'created'} successfully`,
    });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Server error' });
  }
});

// === READ ===
router.get('/', async (_req: Request, res: Response) => {
  try {
    const query = `
      query {
        products {
          id
          title
          slug
          description
          seoTitle
          seoDescription
          status
          content
          imageUrl
          galleryUrls
          createdAt
          category { id title }
          variants {
            id
            attributeValues {
              id
              value
              attribute { id name }
            }
            prices {
              amount
              priceType
              createdAt
            }
            stockTransactions {
              quantity
              date
              type
            }
          }
        }
      }
    `;

    const data = await graphqlRequest(query);

    const products = data.products.map((product: any) => ({
      ...product,
      variants: product.variants.map((variant: any) => {
        const stock = variant.stockTransactions.reduce(
          (sum: number, tx: any) => sum + tx.quantity,
          0
        );
        const price =
          variant.prices
            .filter((p: any) => p.priceType === 'regular')
            .sort((a: any, b: any) => b.createdAt.localeCompare(a.createdAt))[0]?.amount || 0;
        return { ...variant, stock, price };
      }),
    }));

    res.json({ products });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Failed to fetch products' });
  }
});

// === DELETE ===
router.delete('/', async (req: Request, res: Response) => {
  const productId = req.query.id;
  if (!productId || typeof productId !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid product id' });
  }

  try {
    const mutation = `
      mutation DeleteProduct($id: ID!) {
        deleteProduct(where: { id: $id }) { id }
      }
    `;
    await graphqlRequest(mutation, { id: productId });

    return res.json({ success: true, message: `Product ${productId} deleted` });
  } catch (err: any) {
    console.error(err);
    return res.status(500).json({ error: err.message || 'Failed to delete product' });
  }
});

export default router;
