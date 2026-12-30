import { existsSync, readFileSync } from 'node:fs'
import { clean } from './clean.js'
import { demo } from './demo.js'

function snapshot() {
  const file = new URL('./service-usage.json', import.meta.url)
  if (!existsSync(file)) return { ...clean(demo()), demo: true }
  try {
    return clean(JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')))
  } catch (error) {
    console.warn('Cannot read service-usage.json:', error.message)
    return { error: 'Invalid service-usage.json. Upload a corrected file to begin.' }
  }
}

export const usage = JSON.stringify(snapshot())
