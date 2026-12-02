import type { Catalogue, CatalogueDocument, Example, Group, Section } from './api'

/** Where an example sits in the catalogue: for its heading (Group › Document › Section). */
export interface Located {
  example: Example
  group: Group
  document: CatalogueDocument
  section: Section
}

/** Every example by id. */
export function index(catalogue: Catalogue): Map<string, Located> {
  const byId = new Map<string, Located>()
  for (const group of catalogue.groups)
    for (const document of group.documents)
      for (const section of document.sections)
        for (const example of section.examples) byId.set(example.id, { example, group, document, section })
  return byId
}

/** An example's label in the navigation: its English title, or else its first line of code. */
export function label(example: Example): string {
  return example.title ?? codeLabel(example)
}

/** An example's first line that is not blank or a comment. */
export function codeLabel(example: Example): string {
  const lines = example.script.split('\n').map((l) => l.trim())
  return lines.find((l) => l && !l.startsWith('//')) ?? lines[0] ?? ''
}

/** The catalogue with only the examples matching the search (in their script, section or document title). */
export function filter(catalogue: Catalogue, search: string): Catalogue {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return catalogue
  const hit = (example: Example, section: Section, document: CatalogueDocument) => {
    const haystack = `${example.title ?? ''}\n${example.script}\n${section.title}\n${document.title}\n${example.intro ?? ''}`.toLowerCase()
    return words.every((w) => haystack.includes(w))
  }
  return {
    ...catalogue,
    groups: catalogue.groups
      .map((group) => ({
        ...group,
        documents: group.documents
          .map((document) => ({
            ...document,
            sections: document.sections
              .map((section) => ({ ...section, examples: section.examples.filter((e) => hit(e, section, document)) }))
              .filter((section) => section.examples.length),
          }))
          .filter((document) => document.sections.length),
      }))
      .filter((group) => group.documents.length),
  }
}

/** How many examples there are. */
export function count(catalogue: Catalogue): number {
  return catalogue.groups.reduce(
    (n, g) => n + g.documents.reduce((m, d) => m + d.sections.reduce((k, s) => k + s.examples.length, 0), 0),
    0,
  )
}
