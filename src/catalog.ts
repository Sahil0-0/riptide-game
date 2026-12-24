type Entry = { view: string; label: string }
type Category = { id: string; label: string; entries: Entry[] }

const categories: Category[] = [
  { id: 'map', label: 'Midnight Reef map', entries: [{ view: '', label: 'Race map' }] },
  {
    id: 'female-base',
    label: 'Female base',
    entries: [
      { view: 'girl-base', label: 'T-pose' },
      { view: 'girl-surfing', label: 'Surfing' },
      { view: 'crosswind-surfer', label: 'On the hoverboard' },
    ],
  },
  {
    id: 'bandit',
    label: 'Bandit',
    entries: [
      { view: 'bandit', label: 'T-pose' },
      { view: 'bandit-olive', label: 'On Olive-07' },
    ],
  },
  {
    id: 'violet-ray',
    label: 'Violet Ray',
    entries: [
      { view: 'violet', label: 'T-pose' },
      { view: 'violet-crosswind', label: 'On Crosswind' },
    ],
  },
  {
    id: 'hoverboards',
    label: 'Hoverboards',
    entries: [
      { view: 'olive', label: 'Olive-07' },
      { view: 'scarab', label: 'Scarab' },
      { view: 'stingray', label: 'Stingray' },
      { view: 'crosswind', label: 'Crosswind' },
    ],
  },
  { id: 'course', label: 'Course props', entries: [{ view: 'buoy', label: 'Buoy' }] },
]

if (import.meta.env.DEV)
  categories.push({ id: 'labs', label: 'Labs', entries: [{ view: 'water-lab.html', label: 'Water lab' }] })

const root = document.querySelector<HTMLElement>('#props')!
const select = root.querySelector<HTMLSelectElement>('select')!
const variants = root.querySelector<HTMLElement>('#variants')!

const current = new URLSearchParams(location.search).get('view') ?? ''
const owner = (view: string) => categories.find((c) => c.entries.some((e) => e.view === view)) ?? categories[0]

function open(view: string) {
  if (view.endsWith('.html')) return location.assign(view)
  const url = new URL(location.href)
  if (view) url.searchParams.set('view', view)
  else url.searchParams.delete('view')
  location.assign(url)
}

function showVariants(category: Category, active: string) {
  variants.replaceChildren()
  variants.hidden = category.entries.length < 2
  for (const entry of category.entries) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = entry.label
    button.setAttribute('aria-pressed', String(entry.view === active))
    button.onclick = () => open(entry.view)
    variants.append(button)
  }
}

for (const category of categories) {
  const option = document.createElement('option')
  option.value = category.id
  option.textContent = category.label
  select.append(option)
}

const start = owner(current)
select.value = start.id
showVariants(start, current)

select.onchange = () => open(categories.find((c) => c.id === select.value)!.entries[0].view)

addEventListener('pageshow', () => {
  const view = new URLSearchParams(location.search).get('view') ?? ''
  const category = owner(view)
  select.value = category.id
  showVariants(category, view)
})

root.onkeydown = (e) => e.stopPropagation()
