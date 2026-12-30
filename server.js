import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { usage } from './usage.js'

const read = (path) => readFileSync(new URL(path, import.meta.url))
const files = new Map([
  ['/', 'text/html'],
  ['/app.js', 'text/javascript'],
  ['/clean.js', 'text/javascript'],
  ['/metrics.js', 'text/javascript'],
  ['/style.css', 'text/css'],
])
const port = Number(process.env.PORT || 3000)
createServer((req, res) => {
  const path = req.url.split('?')[0]
  if (path === '/api/usage') {
    res.setHeader('Content-Type', 'application/json')
    return res.end(usage)
  }
  if (!files.has(path)) return res.writeHead(404).end('Not found')
  res.setHeader('Content-Type', files.get(path) + '; charset=utf-8')
  res.end(read('./public' + (path === '/' ? '/index.html' : path)))
}).listen(port, '127.0.0.1', () =>
  console.log('Pulse at http://127.0.0.1:' + port),
)
