[CmdletBinding()]
param(
    [string] $NativeProject = 'dist/native-harmony-preview',
    [int] $NativeVersion = 1000001,
    [int] $ResourceVersion = 101,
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

    & .\node_modules\.bin\uni.cmd build -p app-harmony
    if ($LASTEXITCODE -ne 0) { throw 'uni-app 鸿蒙资源编译失败。' }
    & devecocli create --project-path $project --app-name AoxiangAssistant --bundle-name $bundleName --api-level 24
    if ($LASTEXITCODE -ne 0) { throw 'DevEco 工程创建失败。' }

    $compiled = Join-Path $outputRoot 'build/app-harmony'
    $webRoot = Join-Path $project 'entry/src/main/resources/resfile/apps/HBuilder/www'
    $moduleRoot = Join-Path $project 'entry/src/main/ets/uni_modules'
    New-Item -ItemType Directory -Path $webRoot, $moduleRoot -Force | Out-Null
    Get-ChildItem -LiteralPath $compiled | Where-Object Name -ne 'uni_modules' |
        Copy-Item -Destination $webRoot -Recurse -Force
    Copy-Item -LiteralPath (Join-Path $compiled 'uni_modules/index.generated.ets') -Destination $moduleRoot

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
    $nativeSources = Join-Path $repo 'native/harmony'
    Get-ChildItem -LiteralPath $nativeSources |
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
    $moduleText = $moduleText.Replace('"installationFree": false,', '"installationFree": false,' +
        [Environment]::NewLine + '    "requestPermissions": [{"name": "ohos.permission.INTERNET"}],')
    $moduleText = $moduleText.Replace('"abilities": [', @'
"abilities": [
      {
        "name": "PortalAbility",
        "srcEntry": "./ets/entryability/PortalAbility.ets",
        "exported": false,
        "startWindowIcon": "$media:startIcon",
        "startWindowBackground": "$color:start_window_background"
      },
'@)
    Set-Content -LiteralPath $abilityFile -Value $moduleText -Encoding utf8

    $pagesFile = Join-Path $project 'entry/src/main/resources/base/profile/main_pages.json'
    $pages = Get-Content -LiteralPath $pagesFile -Raw | ConvertFrom-Json -AsHashtable
    $pages.src += 'pages/EducationPortal'
    $pages | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $pagesFile -Encoding utf8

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
    $portalAbility = $packedModule.module.abilities | Where-Object name -eq 'PortalAbility'
    if (-not $portalAbility -or $portalAbility.exported -ne $false) { throw 'HAP 缺少应用内部教务登录能力。' }
    $artifact = Join-Path $outputRoot "AoxiangAssistant-harmony-$NativeVersion-$BuildMode-unsigned.hap"
    if (Test-Path -LiteralPath $artifact) { throw "目标包已存在：$artifact。请使用新的版本号。" }
    Copy-Item -LiteralPath $hap -Destination $artifact
    Get-FileHash -LiteralPath $artifact -Algorithm SHA256
} finally {
    Pop-Location
}
