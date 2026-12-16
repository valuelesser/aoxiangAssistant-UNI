const repository = 'valuelesser/aoxiangAssistant-UNI'

export const projectUrls = {
  atomgit: `https://atomgit.com/${repository}`,
  github: `https://github.com/${repository}`,
}

const github = {
  api: `https://api.github.com/repos/${repository}/releases/latest`,
  releaseUrl: tag => `${projectUrls.github}/releases/tag/${encodeURIComponent(tag)}`,
}
const atomgit = {
  api: `https://api.atomgit.com/api/v5/repos/${repository}/releases/latest?type=latest`,
  releaseUrl: () => `${projectUrls.atomgit}/releases`,
}

function releaseVersion(tag) {
  const value = typeof tag === 'string' && tag.trim().match(/^v?(\d+)\.(\d+)\.(\d+)(?:-harmony\.(\d+))?$/i)
  return value ? value.slice(1).map(part => Number(part ?? 0)) : undefined
}

function compareVersions(a, b) {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]
}

export async function checkProjectRelease(currentVersion, request, includeAtomGit, currentBuild = 0) {
  const current = releaseVersion(currentVersion)
  if (!current) throw new Error('当前版本号无效')
  current[3] = currentBuild

  const sources = includeAtomGit ? [atomgit, github] : [github]
  const responses = await Promise.allSettled(sources.map(async source => {
    const { statusCode, data } = await request(source.api)
    if (source === atomgit && statusCode === 400 &&
      (data?.error_message ?? data?.message) === 'No latest release found') return null
    const version = releaseVersion(data?.tag_name)
    if (statusCode !== 200 || !version || data.draft || data.prerelease) throw new Error('无法读取发行版')
    if (version[3] && !includeAtomGit) return null
    return {
      version, tag: data.tag_name, notes: data.body,
      url: source.releaseUrl(data.tag_name),
      hasHap: Array.isArray(data.assets) && data.assets.some(asset => /\.hap$/i.test(asset?.name ?? '')),
    }
  }))

  const releases = responses.flatMap(response => response.status === 'fulfilled' && response.value ? [response.value] : [])
  if (!releases.length && responses.some(response => response.status === 'rejected')) throw new Error('更新检查失败')
  return releases
    .filter(release => compareVersions(release.version, current) > 0)
    .sort((a, b) => compareVersions(b.version, a.version) || Number(b.hasHap) - Number(a.hasHap))[0]
}
