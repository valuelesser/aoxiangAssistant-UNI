[CmdletBinding()]
param(
    [string] $NativeProject = 'dist/native-harmony-v3.0.1-1000023-release',
    [int] $NativeVersion = 1000023,
    [int] $ResourceVersion = 301,
    [ValidateSet('debug', 'release')]
    [string] $BuildMode = 'debug'
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$outputRoot = Join-Path $repo 'dist'
$bundleName = 'com.valuelesser.aoxiangassistant.uniapp'
$runtimeVersion = '5.38.2026112501'
$appLabel = if ($BuildMode -eq 'release') { '翱翔助手' } else { '翱翔助手内测' }
$icon = Join-Path $repo 'src/static/logo.png'

Push-Location -LiteralPath $repo
try {
    $project = [System.IO.Path]::GetFullPath($NativeProject, $repo)
    if (-not $project.StartsWith($outputRoot + [System.IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase)) {
        throw '生成的 DevEco 工程必须位于项目的 dist 目录内。'
    }
    if (Test-Path -LiteralPath $project) { throw '指定的 DevEco 工程目录已存在。请选择新的 dist 子目录以保留现有工程和签名配置。' }

    $uniapp = Join-Path $repo 'uniapp'
    $previousNativeVersion = $env:VITE_HARMONY_NATIVE_VERSION
    try {
        $env:VITE_HARMONY_NATIVE_VERSION = [string]$NativeVersion
        & npm.cmd --prefix $uniapp run build:harmony
    } finally {
        $env:VITE_HARMONY_NATIVE_VERSION = $previousNativeVersion
    }
    if ($LASTEXITCODE -ne 0) { throw 'uni-app 鸿蒙资源编译失败。' }
    & devecocli create --project-path $project --app-name AoxiangAssistant --bundle-name $bundleName --api-level 24
    if ($LASTEXITCODE -ne 0) { throw 'DevEco 工程创建失败。' }

    $compiled = Join-Path $uniapp 'dist/build/app-harmony'
    $webRoot = Join-Path $project 'entry/src/main/resources/resfile/apps/HBuilder/www'
    $moduleRoot = Join-Path $project 'entry/src/main/ets/uni_modules'
    New-Item -ItemType Directory -Path $webRoot, $moduleRoot -Force | Out-Null
    Get-ChildItem -LiteralPath $compiled | Where-Object Name -ne 'uni_modules' |
        Copy-Item -Destination $webRoot -Recurse -Force
    Copy-Item -LiteralPath (Join-Path $compiled 'uni_modules/index.generated.ets') -Destination $moduleRoot
    Copy-Item -LiteralPath (Join-Path $compiled 'uni_modules/ao-campus') -Destination (Join-Path $project 'uni_modules/ao-campus') -Recurse

    $profileFile = Join-Path $project 'build-profile.json5'
    $profile = Get-Content -LiteralPath $profileFile -Raw | ConvertFrom-Json -AsHashtable
    $pluginProfile = Get-Content -LiteralPath (Join-Path $compiled 'uni_modules/build-profile.json5') -Raw | ConvertFrom-Json
    $profile.modules += $pluginProfile.modules
    $profile | ConvertTo-Json -Depth 30 | Set-Content -LiteralPath $profileFile -Encoding utf8

    $entryPackageFile = Join-Path $project 'entry/oh-package.json5'
    $entryPackage = Get-Content -LiteralPath $entryPackageFile -Raw | ConvertFrom-Json -AsHashtable
    $entryPackage.dependencies['@uni_modules/ao-campus'] = 'file:../uni_modules/ao-campus'
    $entryPackage | ConvertTo-Json -Depth 20 | Set-Content -LiteralPath $entryPackageFile -Encoding utf8

    $manifestFile = Join-Path $webRoot 'manifest.json'
    $manifest = Get-Content -LiteralPath $manifestFile -Raw | ConvertFrom-Json -AsHashtable
    $manifest.id = 'HBuilder'
    $manifest.version.code = [string]$ResourceVersion
    $manifest | ConvertTo-Json -Depth 60 | Set-Content -LiteralPath $manifestFile -Encoding utf8

    $packageFile = Join-Path $project 'oh-package.json5'
    $package = Get-Content -LiteralPath $packageFile -Raw | ConvertFrom-Json -AsHashtable
    $package.dependencies['@dcloudio/uni-app-runtime'] = $runtimeVersion
    $package | ConvertTo-Json -Depth 20 | Set-Content -LiteralPath $packageFile -Encoding utf8

    $appFile = Join-Path $project 'AppScope/app.json5'
    $app = Get-Content -LiteralPath $appFile -Raw | ConvertFrom-Json -AsHashtable
    $app.app.versionCode = $NativeVersion
    $app.app.versionName = $manifest.version.name
    $app.app.icon = '$media:app_icon'
    $app | ConvertTo-Json -Depth 20 | Set-Content -LiteralPath $appFile -Encoding utf8
    Copy-Item -LiteralPath $icon -Destination (Join-Path $project 'AppScope/resources/base/media/app_icon.png')
    Copy-Item -LiteralPath $icon -Destination (Join-Path $project 'entry/src/main/resources/base/media/app_icon.png')

    $entryFile = Join-Path $project 'entry/src/main/ets/entryability/EntryAbility.ets'
    Get-ChildItem -LiteralPath (Join-Path $repo 'native/harmony') |
        Copy-Item -Destination (Join-Path $project 'entry/src/main/ets') -Recurse -Force
    @'
import { uni, UniEntryAbility } from '@dcloudio/uni-app-runtime';
import { openPortal, readPortal, clearPortalSession } from './EducationPortal';
import { initUniModules } from '../uni_modules/index.generated';
import BuildProfile from 'BuildProfile';

initUniModules();
uni.registerUTSPlugin('aoxiang-education', { openPortal, readPortal, clearPortalSession });

export default class EntryAbility extends UniEntryAbility {
  constructor() {
    super('HBuilder', { debug: BuildProfile.DEBUG });
  }
}
'@ | Set-Content -LiteralPath $entryFile -Encoding utf8

    $abilityFile = Join-Path $project 'entry/src/main/module.json5'
    $moduleText = Get-Content -LiteralPath $abilityFile -Raw
    $moduleText = $moduleText.Replace('"icon": "$media:layered_image"', '"icon": "$media:app_icon"')
    $module = ConvertFrom-Json -InputObject $moduleText -AsHashtable
    $module.module.abilities += @{
        name = 'PortalAbility'
        srcEntry = './ets/entryability/PortalAbility.ets'
        exported = $false
        startWindowIcon = '$media:startIcon'
        startWindowBackground = '$color:start_window_background'
    }
    $module | ConvertTo-Json -Depth 30 | Set-Content -LiteralPath $abilityFile -Encoding utf8
    $pagesFile = Join-Path $project 'entry/src/main/resources/base/profile/main_pages.json'
    $pages = Get-Content -LiteralPath $pagesFile -Raw | ConvertFrom-Json -AsHashtable
    $pages.src += 'pages/EducationPortal'
    $pages | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath $pagesFile -Encoding utf8
    & npm.cmd --prefix $uniapp run register:harmony -- $project
    if ($LASTEXITCODE -ne 0) { throw '鸿蒙桌面卡片注册失败。' }

    foreach ($part in 'AppScope', 'entry/src/main') {
        $labelFile = Join-Path $project "$part/resources/base/element/string.json"
        $labels = Get-Content -LiteralPath $labelFile -Raw | ConvertFrom-Json
        foreach ($label in $labels.string) {
            if ($label.name -in 'app_name', 'EntryAbility_label') { $label.value = $appLabel }
        }
        $labels | ConvertTo-Json -Depth 10 | Set-Content -LiteralPath $labelFile -Encoding utf8
    }

    Set-Location -LiteralPath $project
    & devecocli build --product default --modules entry --build-mode $BuildMode
    if ($LASTEXITCODE -ne 0) { throw 'DevEco HAP 打包失败。' }

    $hap = Join-Path $project 'entry/build/default/outputs/default/entry-default-unsigned.hap'
    $entries = & tar.exe -tf $hap
    if ($LASTEXITCODE -ne 0) { throw '生成的 HAP 无法读取。' }
    foreach ($entry in 'module.json', 'ets/modules.abc', 'resources/resfile/apps/HBuilder/www/manifest.json',
        'resources/resfile/apps/HBuilder/www/app-service.js', 'resources/resfile/apps/HBuilder/www/__uniappview.html') {
        if ($entry -notin $entries) { throw "HAP 缺少启动资源 $entry。" }
    }
    $packedModule = & tar.exe -xOf $hap module.json | ConvertFrom-Json
    if ($packedModule.app.bundleName -ne $bundleName -or $packedModule.app.versionCode -ne $NativeVersion -or
        $packedModule.app.versionName -ne $manifest.version.name) {
        throw 'HAP 的应用标识或版本与构建参数不符。'
    }
    $entryAbility = $packedModule.module.abilities | Where-Object name -eq 'EntryAbility'
    if ($packedModule.app.icon -ne '$media:app_icon' -or $entryAbility.icon -ne '$media:app_icon' -or
        $packedModule.app.iconId -le 0 -or $entryAbility.iconId -le 0) {
        throw 'HAP 的启动器图标与项目资源不符。'
    }
    $cardAbility = $packedModule.module.extensionAbilities | Where-Object name -eq 'CampusFormAbility'
    if (-not $cardAbility) { throw 'HAP 缺少桌面卡片扩展。' }
    $portalAbility = $packedModule.module.abilities | Where-Object name -eq 'PortalAbility'
    if (-not $portalAbility -or $portalAbility.exported -ne $false) { throw 'HAP 缺少应用内部校园服务窗口。' }
    $permissions = $packedModule.module.requestPermissions.name
    foreach ($permission in 'ohos.permission.INTERNET', 'ohos.permission.PUBLISH_AGENT_REMINDER') {
        if ($permission -notin $permissions) { throw "HAP 缺少权限 $permission。" }
    }
    $artifact = Join-Path $outputRoot "AoxiangAssistant-harmony-$NativeVersion-$BuildMode-unsigned.hap"
    if (Test-Path -LiteralPath $artifact) { throw "目标包已存在：$artifact。请使用新的版本号。" }
    Copy-Item -LiteralPath $hap -Destination $artifact
    Get-FileHash -LiteralPath $artifact -Algorithm SHA256
} finally {
    Pop-Location
}
