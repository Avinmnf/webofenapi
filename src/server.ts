import express from 'express';
import cors from 'cors';
import postsRouter from './routes/posts';
import categoriesRouter from './routes/categories';
import menusRouter from './routes/menus';
import slidersRouter from './routes/sliders';
import postBySlugRouter from './routes/postBySlug'; 

const app = express();
const PORT = process.env.PORT || 3003;

app.use(cors({
  origin: 'http://localhost:3002',
  credentials: true,
}));
app.use(express.json());

app.use('/posts', postsRouter);
app.use('/categories', categoriesRouter);
app.use('/menus', menusRouter);
app.use('/sliders', slidersRouter);
app.use('/posts', postBySlugRouter); // ✅ Add this line

app.get('/', (req, res) => {
  res.send('API server is running');
});

app.listen(PORT, () => {
  console.log(`API server listening on http://localhost:${PORT}`);
});
