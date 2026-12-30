// Vercel runs this file for GET /api/usage. Locally, server.js serves the same data.
import { usage } from '../usage.js'

export default function handler(req, res) {
  res.setHeader('Content-Type', 'application/json')
  res.end(usage)
}
