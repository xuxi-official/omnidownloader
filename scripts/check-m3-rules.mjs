import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(process.cwd(), 'src/renderer')

const COLOR_NAMES =
  'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose'

const RULES = [
  {
    name: 'Tailwind default palette class',
    regex: new RegExp(
      `\\b(?:bg|text|border|ring|outline|fill|stroke|from|via|to)-(?:${COLOR_NAMES})-\\d{2,3}(?:/\\d{1,3})?\\b`,
      'g'
    )
  },
  {
    name: 'Tailwind bg-white / bg-black / text-white / text-black',
    regex: /\b(?:bg|text|border)-(?:white|black)(?:\/\d{1,3})?\b/g
  },
  {
    name: 'Legacy Material 2 heavy shadow class',
    regex: /\bshadow-(?:sm|md|lg|xl|2xl)\b/g
  },
  {
    name: 'Tailwind transition-all (use M3 Expressive motion tokens)',
    regex: /\btransition-all\b/g
  },
  {
    name: 'Raw hex color literal (use --md-sys-color-* tokens)',
    regex: /#[0-9a-fA-F]{3,8}\b/g,
    // Allow seed color constant definition in hct.ts
    allowFileSuffix: ['design-system/hct.ts']
  },
  {
    name: 'Raw rgb()/rgba() literal',
    regex: /\brgba?\s*\(/g
  }
]

function walk(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      files.push(...walk(full))
    } else if (/\.(tsx|ts|css)$/.test(entry.name)) {
      files.push(full)
    }
  }
  return files
}

let violations = 0
for (const file of walk(ROOT)) {
  const rel = path.relative(process.cwd(), file).replace(/\\/g, '/')
  const content = fs.readFileSync(file, 'utf8')
  const lines = content.split('\n')

  for (const rule of RULES) {
    if (rule.allowFileSuffix?.some((s) => rel.endsWith(s))) continue
    lines.forEach((line, idx) => {
      // Skip single-line comments
      const trimmed = line.trim()
      if (trimmed.startsWith('//') || trimmed.startsWith('*')) return
      const matches = line.match(rule.regex)
      if (matches) {
        console.error(`[M3 RULE] ${rel}:${idx + 1} — ${rule.name}: ${matches.join(', ')}`)
        violations++
      }
    })
  }
}

if (violations > 0) {
  console.error(`\nFound ${violations} M3 Expressive rule violation(s).`)
  process.exit(1)
}
console.log('M3 Expressive rules check passed: 0 violations.')
