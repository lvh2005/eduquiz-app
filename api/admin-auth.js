export default function handler(req, res) {
  if (req.method === 'OPTIONS') return res.status(204).end();

  if (req.method === 'GET' || req.method === 'POST') {
    return res.status(200).json({ authenticated: true });
  }

  if (req.method === 'DELETE') {
    return res.status(200).json({ authenticated: false });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}