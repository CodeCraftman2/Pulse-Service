import { existsSync, readFileSync } from 'node:fs'
import { clean } from './clean.js'
import { demo } from './demo.js'

const file = new URL('./service-usage.json', import.meta.url)
const local = existsSync(file)
const input = local ? JSON.parse(readFileSync(file)) : demo()

export const usage = JSON.stringify({
  ...clean(input),
  sourceCount: input.length,
  demo: !local,
})
