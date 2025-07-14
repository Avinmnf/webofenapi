import express from 'express';
import cors from 'cors';
import postsRouter from './routes/posts';
import categoriesRouter from './routes/categories';
import menusRouter from './routes/menus';
import slidersRouter from './routes/sliders';
import postBySlugRouter from './routes/postBySlug';
import productsrouter from './routes/products';
import productBySlugRouter from './routes/productbyslug';
import relatedProductsRouter from './routes/related-products';
import ordersRouter from './routes/orders';
import updateordersRouter from './routes/updateorders';
import getordersRouter from './routes/getorders';

const app = express();
const PORT = process.env.PORT || 3003;

app.use(cors({
  origin: ['http://localhost:3001', 'http://localhost:3002'],
  credentials: true,
}));
app.use(express.json());

app.use('/posts', postsRouter);
app.use('/categories', categoriesRouter);
app.use('/menus', menusRouter);
app.use('/sliders', slidersRouter);
app.use('/postBySlug', postBySlugRouter);
app.use('/products', productsrouter);
app.use('/productbyslug', productBySlugRouter);
app.use('/related-products', relatedProductsRouter);
app.use('/orders', ordersRouter);
app.use('/updateorders', updateordersRouter);
app.use('/getorders', getordersRouter);

app.get('/', (req, res) => {
  res.send('API server is running');
});

app.listen(PORT, () => {
  console.log(`API server listening on http://localhost:${PORT}`);
});
