/** @param {string} path @param {RequestInit} [options] */
export async function request(path, options) {
  const response = await fetch(path, options)
  const data = await response.json()
  if (!response.ok) throw new Error(data.message || '请求失败')
  return data
}

/** @param {string} keyword */
export function getDevices(keyword) {
  return request('/api/devices?' + new URLSearchParams({ keyword }))
}

/** @param {string} code */
export function getDevice(code) {
  return request('/api/devices/' + encodeURIComponent(code))
}

/** @param {string} code @param {string} status @param {string} note */
export function saveRecord(code, status, note) {
  return request('/api/devices/' + encodeURIComponent(code) + '/records', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status, note }),
  })
}
