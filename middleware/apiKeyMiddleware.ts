import { generateApiKey } from '../lib/apiKey'; // correct relative path
const SECRET = process.env.API_SECRET_NAME!;

export function apiKeyMiddleware(req: any, res: any, next: any) {
    const clientKey = req.headers['x-api-key'];
    if (!clientKey || typeof clientKey !== 'string') {
        return res.status(401).json({ error: 'Missing API key' });
    }

    const expectedKey = generateApiKey(process.env.API_SECRET_NAME!);

    if (clientKey !== expectedKey) {
        return res.status(403).json({ error: 'Invalid API key' });
    }

    next();
}
