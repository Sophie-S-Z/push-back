import copyJson from '../../../content/copy.json'

/** All interface text. Owned by WS-E in content/copy.json. */
export const copy = copyJson

/** Fills `{name}` placeholders: fmt("{n} rounds left", { n: 2 }). Unknown names stay as written. */
export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = vars[name]
    return value === undefined ? match : String(value)
  })
}
