// Browser side of the admin API. Throws an Error with a message to show;
// error.status is the HTTP status.
export async function adminApi(path, method = 'GET', body) {
  const res = await fetch(`/api/admin/${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const error = new Error(data?.error || (res.status === 401 ? 'Admin password required' : 'Could not save. Try again.'))
    error.status = res.status
    throw error
  }
  return data
}
