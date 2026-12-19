import { getResponse } from 'msw'

import { disabled, handlers } from './handlers'

// /api istekleri ağa çıkmadan handlers'tan yanıtlanır (service worker gerekmez); diğerleri aynen gider.
const realFetch = window.fetch.bind(window)
window.fetch = async (input, init) => {
  const request = new Request(input, init)
  if (!new URL(request.url).pathname.startsWith('/api/')) return realFetch(input, init)
  return (await getResponse(handlers, request)) ?? disabled()
}
