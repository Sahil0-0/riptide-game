const speed = 0.6
export const characterViews = ['girl-base', 'girl-surfing', 'crosswind-surfer', 'bandit', 'bandit-olive', 'violet', 'violet-crosswind']

export function createSpin(view: string | null) {
  if (!characterViews.includes(view ?? '')) return () => 0
  let spinning = new URLSearchParams(location.search).has('spin')
  const bar = document.createElement('div')
  bar.id = 'spin'
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = 'Auto-rotate'
  button.title = 'Auto-rotate (O)'
  button.setAttribute('aria-keyshortcuts', 'O')
  button.setAttribute('aria-pressed', String(spinning))
  const toggle = () => {
    spinning = !spinning
    button.setAttribute('aria-pressed', String(spinning))
    const url = new URL(location.href)
    if (spinning) url.searchParams.set('spin', '1')
    else url.searchParams.delete('spin')
    history.replaceState(history.state, '', url)
  }
  button.onclick = () => {
    button.blur()
    toggle()
  }
  bar.append(button)
  document.querySelector('#props')!.append(bar)
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'o' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
    if (['5', '6'].includes(document.body.dataset.mode ?? '')) toggle()
  })
  return () => (spinning ? speed : 0)
}
