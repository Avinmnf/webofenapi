import express from 'express';
import cors from 'cors';
import postsRouter from './routes/posts';

const app = express();
const PORT = process.env.PORT || 3003;

app.use(cors({
    origin: 'http://localhost:3002', // your frontend origin
    credentials: true, // if you use cookies/auth
})); app.use(express.json());

app.use('/posts', postsRouter);

app.get('/', (req, res) => {
    res.send('API server is running');
});

app.listen(PORT, () => {
    console.log(`API server listening on http://localhost:${PORT}`);
});
