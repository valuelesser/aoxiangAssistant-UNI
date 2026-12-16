import assert from 'node:assert/strict'
import test from 'node:test'
import { checkProjectRelease, projectUrls } from '../src/services/projectReleases.js'

const release = (tag_name, assets = []) => ({ statusCode: 200, data: { tag_name, assets } })
const isAtomGit = url => url.startsWith('https://api.atomgit.com/')

test('compares HarmonyOS rebuilds without changing the displayed version', async () => {
  const request = () => release('v3.0.1-harmony.1000023')
  assert.equal((await checkProjectRelease('3.0.1', request, true, 1000022)).tag, 'v3.0.1-harmony.1000023')
  assert.equal(await checkProjectRelease('3.0.1', request, true, 1000023), undefined)
})

test('selects the newer release even if the other source also responds', async () => {
  const found = await checkProjectRelease('3.0.1', url =>
    isAtomGit(url) ? release('v3.10.0') : release('v3.9.0'), true)
  assert.equal(found.tag, 'v3.10.0')
  assert.equal(found.url, `${projectUrls.atomgit}/releases`)
})

test('falls back to GitHub when AtomGit has no release', async () => {
  const request = url => isAtomGit(url)
    ? { statusCode: 400, data: { error_message: 'No latest release found' } }
    : release('v3.0.1')
  assert.equal(await checkProjectRelease('3.0.1', request, true), undefined)
  assert.equal((await checkProjectRelease('3.0.0', request, true)).url, `${projectUrls.github}/releases/tag/v3.0.1`)
})

test('prefers a release with a HAP when tags match and reports an unavailable check', async () => {
  const found = await checkProjectRelease('3.0.1', url =>
    release('v3.0.2', isAtomGit(url) ? [] : [{ name: 'aoxiang.hap' }]), true)
  assert.equal(found.url, `${projectUrls.github}/releases/tag/v3.0.2`)
  await assert.rejects(checkProjectRelease('3.0.1', url => isAtomGit(url)
    ? { statusCode: 400, data: { error_message: 'No latest release found' } }
    : Promise.reject(new Error('offline')), true), /更新检查失败/)
})
