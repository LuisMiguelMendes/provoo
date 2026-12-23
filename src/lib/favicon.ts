export const PROVOO_FAVICON = '/provoo_icone.png'

export function setPageFavicon(url: string | null) {
  let link = document.querySelector<HTMLLinkElement>('#app-favicon')
  if (!url) {
    link?.remove()
    return
  }
  if (!link) {
    link = document.createElement('link')
    link.id = 'app-favicon'
    link.rel = 'icon'
    document.head.append(link)
  }
  link.href = url
}
