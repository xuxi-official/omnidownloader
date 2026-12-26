const BRIDGE_ENDPOINT = 'http://127.0.0.1:16808/enqueue'

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'omni-send-link',
    title: '发送到 OmniDownloader 下载',
    contexts: ['link', 'video', 'audio', 'page']
  })
})

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const targetUrl = info.linkUrl || info.srcUrl || info.pageUrl || tab?.url
  if (!targetUrl) return

  const { pairingToken } = await chrome.storage.local.get('pairingToken')
  if (!pairingToken) {
    console.warn('[OmniDownloader Companion] Missing pairing token. Please configure it in extension storage.')
    return
  }

  try {
    await fetch(BRIDGE_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${pairingToken}`
      },
      body: JSON.stringify({
        url: targetUrl,
        headers: tab?.url ? { Referer: tab.url } : {}
      })
    })
  } catch (err) {
    console.warn('[OmniDownloader Companion] Failed to reach local bridge:', err)
  }
})
