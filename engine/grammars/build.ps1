# Build tree-sitter grammar DLLs for HoloGram dynamic loading.
# Usage: .\build.ps1 <language>
#        .\build.ps1 -All        # batch build from grammars.txt list
#
# Requires: git, gcc/g++ (mingw64)
# Note:    markdown requires -DTREE_SITTER_MARKDOWN_AVOID_CRASH for C++ scanner
# Output:  grammars/tree-sitter-<lang>.dll
# Pins:    grammars.lock (tag + commit) — fetch + checkout always verify the pinned commit

param(
    [string]$Language,
    [switch]$All
)

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$BuildDir  = Join-Path $ScriptDir "build"
$OutDir    = $ScriptDir  # grammars/ directory
$PinFile   = Join-Path $ScriptDir "grammars.lock"

function Read-GrammarPins {
    if (-not (Test-Path -LiteralPath $PinFile)) {
        throw "Missing pin file: $PinFile"
    }
    $pins = @{}
    foreach ($raw in (Get-Content -LiteralPath $PinFile -Encoding utf8)) {
        $line = ($raw -replace '#.*$', '').Trim()
        if (-not $line) { continue }
        $parts = $line -split '\s+'
        if ($parts.Count -ne 3 -or $parts[1] -notmatch '^\S+$' -or $parts[2] -notmatch '^[0-9a-f]{40}$') {
            throw "Bad grammars.lock line: $raw"
        }
        if ($pins.ContainsKey($parts[0])) {
            throw "Duplicate language in grammars.lock: $($parts[0])"
        }
        $pins[$parts[0]] = @{ Tag = $parts[1]; Commit = $parts[2] }
    }
    return $pins
}

function Sync-GrammarCheckout {
    param(
        [string]$Language,
        [string]$RepoUrl,
        [string]$RepoDir,
        [string]$Tag,
        [string]$Commit
    )
    if ((Test-Path -LiteralPath $RepoDir) -and -not (Test-Path -LiteralPath (Join-Path $RepoDir ".git"))) {
        throw "$RepoDir exists but is not a git repository - remove it and rerun"
    }
    $head = $null
    if (Test-Path -LiteralPath (Join-Path $RepoDir ".git")) {
        $head = (& git -C $RepoDir rev-parse HEAD 2>$null)
        if ($LASTEXITCODE -ne 0) { $head = $null }
    }
    if (-not $head -or $head.Trim() -ne $Commit) {
        if (-not (Test-Path -LiteralPath (Join-Path $RepoDir ".git"))) {
            & git init --quiet $RepoDir
            if ($LASTEXITCODE -ne 0) { throw "git init failed: $RepoDir" }
            & git -C $RepoDir remote add origin $RepoUrl
            if ($LASTEXITCODE -ne 0) { throw "git remote add failed: $RepoDir" }
        }
        Write-Host "  fetching $Language $Tag ..."
        & git -C $RepoDir fetch --depth 1 --quiet origin "refs/tags/$Tag"
        if ($LASTEXITCODE -ne 0) { throw "Failed to fetch $Language $Tag" }
        $fetched = (& git -C $RepoDir rev-parse "FETCH_HEAD^{commit}").Trim()
        if ($LASTEXITCODE -ne 0 -or $fetched -ne $Commit) {
            throw "$Language $Tag resolves to $fetched, expected pinned commit $Commit"
        }
        & git -C $RepoDir checkout --quiet --detach --force $Commit
        if ($LASTEXITCODE -ne 0) { throw "Failed to checkout $Language at $Commit" }
    }
    $actual = (& git -C $RepoDir rev-parse HEAD).Trim()
    if ($LASTEXITCODE -ne 0 -or $actual -ne $Commit) {
        throw "$Language HEAD is $actual, expected pinned commit $Commit"
    }
}

$GrammarPins = Read-GrammarPins

function Build-Grammar($lang) {
    $repoUrl = "https://github.com/tree-sitter-grammars/tree-sitter-$lang.git"
    $repoDir = Join-Path $BuildDir "tree-sitter-$lang"
    $dllName = "tree-sitter-$lang.dll"
    $dllPath = Join-Path $OutDir $dllName
    $pin = $GrammarPins[$lang]
    if (-not $pin) { throw "No pinned source for '$lang' in grammars.lock" }

    Write-Host "=== Building $lang ===" -ForegroundColor Cyan

    Write-Host "  pinned $($pin.Tag) ($($pin.Commit.Substring(0, 12)))"
    Sync-GrammarCheckout -Language $lang -RepoUrl $repoUrl -RepoDir $repoDir -Tag $pin.Tag -Commit $pin.Commit

    # Find parser.c — flat repos (kotlin, toml) 递归找即可；markdown 是 monorepo，
    # 里面有**两个**语法（block 与 inline），导出符号不同名
    # （tree_sitter_markdown vs tree_sitter_markdown_inline），而产物文件名一律是
    # tree-sitter-markdown.dll —— 引擎按 `tree_sitter_{grammar}` 找符号，选中 inline
    # 就等于发一个永远加载不上的库。递归枚举顺序不保证，故钉死 block（与 build.sh 同源）。
    if ($lang -eq "markdown") {
        $parserC = Join-Path $repoDir "tree-sitter-markdown\src\parser.c"
        if (-not (Test-Path $parserC)) {
            Write-Host "  ERROR: no parser.c found at $parserC" -ForegroundColor Red
            return
        }
        $srcDir = Split-Path -Parent $parserC
    } else {
        $found = Get-ChildItem -Path $repoDir -Filter "parser.c" -Recurse -File | Select-Object -First 1
        if (-not $found) {
            Write-Host "  ERROR: no parser.c found in $repoDir" -ForegroundColor Red
            return
        }
        $srcDir = $found.Directory.FullName
        $parserC = $found.FullName
    }
    $scannerC = Join-Path $srcDir "scanner.c"
    $scannerCC = Join-Path $srcDir "scanner.cc"

    $srcFiles = @($parserC)
    if (Test-Path $scannerC)  { $srcFiles += $scannerC }
    if (Test-Path $scannerCC) { $srcFiles += $scannerCC }

    $gccArgs = @(
        "-shared", "-o", $dllPath,
        "-I", $srcDir,
        "-fPIC", "-O2",
        "-static-libgcc", "-static-libstdc++"
    ) + $srcFiles

    # markdown 的 C++ scanner 需要这个 flag（见文件头注释）。纯 C 的
    # kotlin / toml 不受影响，只出 unused-function 警告。
    if ($lang -eq "markdown") {
        $gccArgs += "-DTREE_SITTER_MARKDOWN_AVOID_CRASH"
    }

    Write-Host "  gcc $($gccArgs -join ' ')"
    & gcc @gccArgs

    if ($LASTEXITCODE -ne 0) {
        Write-Host "  FAILED" -ForegroundColor Red
    } else {
        $size = [math]::Round((Get-Item $dllPath).Length / 1KB, 0)
        Write-Host "  OK -> $dllName ($size KB)" -ForegroundColor Green
    }
}

if ($All) {
    $listFile = Join-Path $ScriptDir "grammars.txt"
    if (-not (Test-Path $listFile)) {
        Write-Host "No grammars.txt found. Create one with one language per line." -ForegroundColor Yellow
        exit 1
    }
    Get-Content $listFile | ForEach-Object {
        $line = $_.Trim()
        if ($line -and -not $line.StartsWith("#")) {
            Build-Grammar $line
        }
    }
} elseif ($Language) {
    Build-Grammar $Language
} else {
    Write-Host @"
Usage:
  .\build.ps1 kotlin        # build one grammar
  .\build.ps1 -All          # batch build from grammars.txt

Requires: git, gcc (mingw64)
Output:   grammars/tree-sitter-<lang>.dll
"@
}
