<#
  SISTEMA JIP 2027 — SERVIDOR LOCAL POWERSHELL (SEGURO • ZERO DEPENDÊNCIAS)
  - Autenticação real no servidor (/api/login, /api/me, /api/logout, /api/change-password)
  - Senhas com hash SHA-256 iterado (5000x) + salt aleatório em data/jip2027-auth.json (nunca expostas)
  - Troca obrigatória de senha provisória no 1º login (mustChangePassword)
  - Gestão RBAC protegida para Master (/api/users/save, /api/users/reset-password, /api/users/delete)
  - Endpoint público somente-leitura para Modo Telão (/api/public-live)
  - Proteção contra brute-force, path traversal, leitura de /data/ e CORS irrestrito
#>
param(
  [int]$Port = 8086
)

$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Split-Path -Parent $MyInvocation.MyCommand.Path)).Path
$RootWithSep = $Root.TrimEnd('\') + '\'
$DataDir = Join-Path $Root "data"
$BackupsDir = Join-Path $DataDir "backups"
$BackupsDirWithSep = $BackupsDir.TrimEnd('\') + '\'
$StateFile = Join-Path $DataDir "jip2027-cloud-state.json"
$AuthFile = Join-Path $DataDir "jip2027-auth.json"
$AiConfigFile = Join-Path $DataDir "jip2027-ai.json"
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)
try { [System.Net.ServicePointManager]::SecurityProtocol = [System.Net.SecurityProtocolType]::Tls12 } catch {}
$MaxBodyBytes = 15 * 1024 * 1024
$MaxServerBackups = 30

if (-not (Test-Path $DataDir)) {
  New-Item -ItemType Directory -Path $DataDir | Out-Null
}
if (-not (Test-Path $BackupsDir)) {
  New-Item -ItemType Directory -Path $BackupsDir | Out-Null
}

function Write-Utf8File([string]$FilePath, [string]$Text) {
  [System.IO.File]::WriteAllText($FilePath, $Text, $Utf8NoBom)
}

function Convert-ToBackupSlug([string]$Text) {
  if (-not $Text) { return "snapshot" }
  $norm = $Text.Normalize([System.Text.NormalizationForm]::FormD)
  $sb = New-Object System.Text.StringBuilder
  foreach ($ch in $norm.ToCharArray()) {
    $cat = [System.Globalization.CharUnicodeInfo]::GetUnicodeCategory($ch)
    if ($cat -ne [System.Globalization.UnicodeCategory]::NonSpacingMark) {
      [void]$sb.Append($ch)
    }
  }
  $clean = $sb.ToString().ToLower() -replace '[^a-z0-9]+', '-'
  $clean = $clean.Trim('-')
  if (-not $clean) { return "snapshot" }
  if ($clean.Length -gt 32) { $clean = $clean.Substring(0, 32).Trim('-') }
  return $clean
}

function Resolve-SafeBackupPath([string]$Filename) {
  if (-not $Filename -or ($Filename -notmatch '^[a-zA-Z0-9._-]+\.json$')) { return $null }
  $full = [System.IO.Path]::GetFullPath((Join-Path $BackupsDir $Filename))
  if (-not $full.StartsWith($BackupsDirWithSep, [System.StringComparison]::OrdinalIgnoreCase)) { return $null }
  return $full
}

function Save-ServerBackupFile($SnapshotObj, [string]$Label, [string]$ActorName, [string]$Kind = "manual") {
  if ($null -eq $SnapshotObj) { return $null }
  $authUsers = Load-AuthUsers
  $safeUsers = @($authUsers | ForEach-Object { To-SafeUser $_ })
  $clone = ($SnapshotObj | ConvertTo-Json -Depth 20 -Compress | ConvertFrom-Json)
  $clone | Add-Member -NotePropertyName "users" -NotePropertyValue $safeUsers -Force
  $nowUtc = (Get-Date).ToUniversalTime()
  $stamp = (Get-Date).ToString("yyyyMMdd-HHmmss")
  $slug = Convert-ToBackupSlug $Label
  $filename = "jip2027-bkp-$stamp-$slug.json"
  $targetPath = Resolve-SafeBackupPath $filename

  $metaObj = [PSCustomObject]@{
    app        = "Sistema JIP 2027"
    mode       = "full"
    label      = if ($Label) { $Label.Trim() } else { "Backup do Servidor" }
    kind       = if ($Kind -eq "auto") { "auto" } else { "manual" }
    exportedAt = $nowUtc.ToString("o")
    exportedBy = if ($ActorName) { $ActorName } else { "Master" }
    source     = "server-disk"
  }
  $clone | Add-Member -NotePropertyName "backupMeta" -NotePropertyValue $metaObj -Force

  $jsonText = $clone | ConvertTo-Json -Depth 20
  Write-Utf8File $targetPath $jsonText

  # Mantém no máximo $MaxServerBackups arquivos mais recentes
  $existingFiles = @(Get-ChildItem -Path $BackupsDir -Filter "*.json" -File -ErrorAction SilentlyContinue | Sort-Object LastWriteTimeUtc -Descending)
  if ($existingFiles.Count -gt $MaxServerBackups) {
    $existingFiles | Select-Object -Skip $MaxServerBackups | ForEach-Object {
      try { Remove-Item -Path $_.FullName -Force -ErrorAction SilentlyContinue } catch {}
    }
  }

  $fi = Get-Item -Path $targetPath
  return [PSCustomObject]@{
    filename      = $fi.Name
    sizeKb        = [Math]::Max(1, [Math]::Round($fi.Length / 1024))
    modifiedAt    = $fi.LastWriteTimeUtc.ToString("o")
    label         = $metaObj.label
    kind          = $metaObj.kind
    createdBy     = $metaObj.exportedBy
    athletesCount = if ($null -ne $clone.athletes) { @($clone.athletes).Count } else { 0 }
    matchesCount  = if ($null -ne $clone.matches) { @($clone.matches).Count } else { 0 }
  }
}

function New-RandomHex([int]$NumBytes = 16) {
  $bytes = New-Object byte[] $NumBytes
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $rng.GetBytes($bytes)
  $rng.Dispose()
  return ([System.BitConverter]::ToString($bytes).Replace("-", "").ToLower())
}

function Hash-Password([string]$Password, [string]$Salt = "", [int]$Iters = 100000) {
  if (-not $Salt) { $Salt = New-RandomHex 16 }
  $saltBytes = [System.Text.Encoding]::UTF8.GetBytes("jip2027:" + $Salt)
  $kdf = New-Object System.Security.Cryptography.Rfc2898DeriveBytes($Password, $saltBytes, $Iters, [System.Security.Cryptography.HashAlgorithmName]::SHA256)
  try {
    $hash = $kdf.GetBytes(32)
    $hex = [System.BitConverter]::ToString($hash).Replace("-", "").ToLower()
    return "pbkdf2`$$Iters`$$Salt`$$hex"
  } finally {
    $kdf.Dispose()
  }
}

function Hash-LegacySha256i([string]$Password, [string]$Salt, [int]$Iters = 5000) {
  $sha = [System.Security.Cryptography.SHA256]::Create()
  try {
    $buf = [System.Text.Encoding]::UTF8.GetBytes("jip2027:" + $Salt + ":" + $Password)
    $hash = $sha.ComputeHash($buf)
    for ($i = 1; $i -lt $Iters; $i++) {
      $hash = $sha.ComputeHash($hash)
    }
    $hex = [System.BitConverter]::ToString($hash).Replace("-", "").ToLower()
    return "sha256i`$$Iters`$$Salt`$$hex"
  } finally {
    $sha.Dispose()
  }
}

function Test-Password([string]$Password, [string]$StoredHash) {
  if (-not $StoredHash) { return $false }
  $parts = $StoredHash.Split('$')
  if ($parts.Length -ne 4) { return $false }
  if ($parts[0] -eq "pbkdf2") {
    $expected = Hash-Password $Password $parts[2] ([int]$parts[1])
  } elseif ($parts[0] -eq "sha256i") {
    $expected = Hash-LegacySha256i $Password $parts[2] ([int]$parts[1])
  } else {
    return $false
  }
  if ($expected.Length -ne $StoredHash.Length) { return $false }
  $diff = 0
  for ($i = 0; $i -lt $expected.Length; $i++) {
    $diff = $diff -bor ([int][char]$expected[$i] -bxor [int][char]$StoredHash[$i])
  }
  return ($diff -eq 0)
}

function Get-DefaultCategories([string]$Role) {
  switch ($Role) {
    "master"     { return @("hub_consulta","times","calendario","chaveamento","classificacao","arbitragem","inscricoes","sala_vidro","administracao") }
    "coord"      { return @("hub_consulta","times","calendario","chaveamento","classificacao","arbitragem","inscricoes","sala_vidro") }
    "orientador" { return @("hub_consulta","times","calendario","chaveamento","classificacao","sala_vidro") }
    default      { return @("hub_consulta","arbitragem") }
  }
}

function Get-UserCategories($UserObj) {
  if ($null -ne $UserObj.categories -and $UserObj.categories.Count -gt 0) {
    return @($UserObj.categories)
  }
  return Get-DefaultCategories ([string]$UserObj.role)
}

function Test-IsMaster($UserObj) {
  if ($null -eq $UserObj) { return $false }
  $cats = Get-UserCategories $UserObj
  return ($cats -contains "administracao")
}

function Test-CanManageAllMatches($UserObj) {
  if ($null -eq $UserObj) { return $false }
  $cats = Get-UserCategories $UserObj
  return (($cats -contains "administracao") -or ($cats -contains "sala_vidro") -or ($cats -contains "chaveamento"))
}

function Normalize-MatchText([string]$Text) {
  if (-not $Text) { return "" }
  $norm = $Text.Normalize([System.Text.NormalizationForm]::FormD)
  $sb = New-Object System.Text.StringBuilder
  foreach ($ch in $norm.ToCharArray()) {
    $cat = [System.Globalization.CharUnicodeInfo]::GetUnicodeCategory($ch)
    if ($cat -ne [System.Globalization.UnicodeCategory]::NonSpacingMark) {
      [void]$sb.Append($ch)
    }
  }
  return $sb.ToString().ToLower().Trim()
}

function Test-IsMatchAssignedToUser($MatchObj, $UserObj) {
  if ($null -eq $MatchObj -or $null -eq $UserObj) { return $false }
  if ($MatchObj.refereeId) {
    return ([string]$MatchObj.refereeId -eq [string]$UserObj.id)
  }
  if ($MatchObj.refereeEmail) {
    return (([string]$MatchObj.refereeEmail).ToLower() -eq ([string]$UserObj.email).ToLower())
  }
  if ($MatchObj.referee -and $UserObj.name) {
    return ((Normalize-MatchText ([string]$MatchObj.referee)) -eq (Normalize-MatchText ([string]$UserObj.name)))
  }
  return $false
}

function Test-OnlyKnockoutSlotAdvanced($OldMatch, $NewMatch) {
  if ($null -eq $OldMatch -or $null -eq $NewMatch) { return $false }
  $sameScore = ([int]$OldMatch.scoreA -eq [int]$NewMatch.scoreA) -and ([int]$OldMatch.scoreB -eq [int]$NewMatch.scoreB)
  $sameStatus = ([string]$OldMatch.status -eq [string]$NewMatch.status)
  $sameWo = ([string]$OldMatch.woWinner -eq [string]$NewMatch.woWinner)
  $oldEv = if ($null -ne $OldMatch.events) { @($OldMatch.events).Count } else { 0 }
  $newEv = if ($null -ne $NewMatch.events) { @($NewMatch.events).Count } else { 0 }
  return ($sameScore -and $sameStatus -and $sameWo -and ($oldEv -eq $newEv))
}

function To-SafeUser($UserObj) {
  return [PSCustomObject]@{
    id                 = [string]$UserObj.id
    name               = [string]$UserObj.name
    email              = [string]$UserObj.email
    role               = [string]$UserObj.role
    roleLabel          = [string]$UserObj.roleLabel
    categories         = @(Get-UserCategories $UserObj)
    mustChangePassword = [bool]$UserObj.mustChangePassword
    passwordUpdatedAt  = $UserObj.passwordUpdatedAt
  }
}

function Initialize-AuthStore {
  if (-not (Test-Path $AuthFile)) {
    $nowIso = (Get-Date).ToUniversalTime().ToString("o")
    $seedList = @(
      @{ id="usr_master"; name="Prof. Heitor (Admin Master)";       email="master@poliedro.com";   pass="jip2027";    role="master";  roleLabel="Administrador Master";  must=$false },
      @{ id="usr_coord";  name="Coord. Ana Paula (Sala de Vidro)";  email="coord@poliedro.com";    pass="mesa2027";   role="coord";   roleLabel="Coordenador / Mesário"; must=$false },
      @{ id="usr_coord2"; name="Coord. Carlos Eduardo (Mesário)";   email="carlos@poliedro.com";   pass="mesa2027";   role="coord";   roleLabel="Coordenador / Mesário"; must=$false },
      @{ id="usr_arb1";   name="Prof. Marcelo Rocha";               email="arbitro@poliedro.com";  pass="quadra2027"; role="arbitro"; roleLabel="Árbitro / Anotador";    must=$false },
      @{ id="usr_arb2";   name="Profa. Fernanda Costa";             email="fernanda@poliedro.com"; pass="quadra2027"; role="arbitro"; roleLabel="Árbitro / Anotador";    must=$true  },
      @{ id="usr_arb3";   name="Prof. Ricardo Mendes";              email="ricardo@poliedro.com";  pass="quadra2027"; role="arbitro"; roleLabel="Árbitro / Anotador";    must=$false },
      @{ id="usr_arb4";   name="Profa. Beatriz Lima";               email="beatriz@poliedro.com";  pass="quadra2027"; role="arbitro"; roleLabel="Árbitro / Anotador";    must=$false },
      @{ id="usr_arb5";   name="Prof. Thiago Nogueira";             email="thiago@poliedro.com";   pass="quadra2027"; role="arbitro"; roleLabel="Árbitro / Anotador";    must=$false },
      @{ id="usr_arb6";   name="Profa. Juliana Alves";              email="juliana@poliedro.com";  pass="quadra2027"; role="arbitro"; roleLabel="Árbitro / Anotador";    must=$false }
    )
    $usersOut = @()
    foreach ($u in $seedList) {
      $usersOut += [PSCustomObject]@{
        id                 = $u.id
        name               = $u.name
        email              = $u.email
        role               = $u.role
        roleLabel          = $u.roleLabel
        categories         = @(Get-DefaultCategories $u.role)
        passHash           = Hash-Password $u.pass
        mustChangePassword = [bool]$u.must
        passwordUpdatedAt  = $nowIso
      }
    }
    $store = [PSCustomObject]@{ users = $usersOut }
    Write-Utf8File $AuthFile ($store | ConvertTo-Json -Depth 10)
  }
}

function Load-AuthUsers {
  Initialize-AuthStore
  $raw = [System.IO.File]::ReadAllText($AuthFile, $Utf8NoBom)
  $obj = $raw | ConvertFrom-Json
  return @($obj.users)
}

function Save-AuthUsers($UsersArray) {
  $store = [PSCustomObject]@{ users = @($UsersArray) }
  Write-Utf8File $AuthFile ($store | ConvertTo-Json -Depth 10)
}

function Load-AiConfig {
  if (-not (Test-Path $AiConfigFile)) {
    return [PSCustomObject]@{ enabled = $false; model = "gemini-4-hydrogen"; apiKey = "" }
  }
  try {
    $raw = [System.IO.File]::ReadAllText($AiConfigFile, $Utf8NoBom)
    $obj = $raw | ConvertFrom-Json
    return [PSCustomObject]@{
      enabled = [bool]$obj.enabled
      model   = if ($obj.model) { [string]$obj.model } else { "gemini-4-hydrogen" }
      apiKey  = if ($obj.apiKey) { ([string]$obj.apiKey).Trim() } else { "" }
    }
  } catch {
    return [PSCustomObject]@{ enabled = $false; model = "gemini-4-hydrogen"; apiKey = "" }
  }
}

function Save-AiConfig($CfgObj) {
  Write-Utf8File $AiConfigFile ($CfgObj | ConvertTo-Json -Depth 5)
}

function Extract-GeminiInteractionText($Data) {
  if ($null -eq $Data) { return "" }
  if ($Data.output_text) { return ([string]$Data.output_text).Trim() }
  $parts = @()
  if ($null -ne $Data.steps) {
    foreach ($st in @($Data.steps)) {
      if ($null -ne $st.content) {
        if ($st.content -is [System.Array] -or $st.content -is [System.Collections.IList]) {
          foreach ($item in $st.content) {
            if ($item.text) { $parts += [string]$item.text }
          }
        } elseif ($null -ne $st.content.parts) {
          foreach ($p in @($st.content.parts)) {
            if ($p.text) { $parts += [string]$p.text }
          }
        }
      } elseif ($null -ne $st.parts) {
        foreach ($p in @($st.parts)) {
          if ($p.text) { $parts += [string]$p.text }
        }
      }
    }
  }
  if ($parts.Count -eq 0 -and $null -ne $Data.outputs) {
    foreach ($o in @($Data.outputs)) {
      if ($o.text) { $parts += [string]$o.text }
    }
  }
  return ($parts -join "`n").Trim()
}

function Ensure-StateFile {
  if (-not (Test-Path $StateFile)) {
    Write-Utf8File $StateFile '{"version":0,"updatedAt":null,"snapshot":null,"liveState":null,"lastEvent":null}'
  }
}

function Load-CloudState {
  Ensure-StateFile
  $raw = [System.IO.File]::ReadAllText($StateFile, $Utf8NoBom)
  return ($raw | ConvertFrom-Json)
}

function Save-CloudState($StateObj) {
  Write-Utf8File $StateFile ($StateObj | ConvertTo-Json -Depth 20 -Compress)
}

function Append-ServerAuditLog($StateObj, [string]$Actor, [string]$Role, [string]$Action, [string]$Details) {
  if ($null -eq $StateObj.snapshot) { return }
  $entry = [PSCustomObject]@{
    id        = "log_" + [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    timestamp = (Get-Date).ToUniversalTime().ToString("o")
    actor     = $Actor
    role      = $Role
    action    = $Action
    details   = $Details
  }
  $existing = @()
  if ($null -ne $StateObj.snapshot.auditLogs) { $existing = @($StateObj.snapshot.auditLogs) }
  $combined = @($entry) + $existing
  if ($combined.Count -gt 500) { $combined = $combined[0..499] }
  $StateObj.snapshot | Add-Member -NotePropertyName "auditLogs" -NotePropertyValue $combined -Force
}

function Sync-SafeUsersIntoSnapshot($StateObj, $AuthUsers) {
  if ($null -eq $StateObj.snapshot) { return }
  $safeUsers = @($AuthUsers | ForEach-Object { To-SafeUser $_ })
  $StateObj.snapshot | Add-Member -NotePropertyName "users" -NotePropertyValue $safeUsers -Force
}

# Sessões em memória + Rate Limit por e-mail
$Sessions = @{}
$LoginAttempts = @{}
$IdleMinutes = 60
$MaxSessionHours = 12

function Get-BearerToken($Req) {
  $authHeader = $Req.Headers["Authorization"]
  if ($authHeader -and $authHeader.StartsWith("Bearer ", [System.StringComparison]::OrdinalIgnoreCase)) {
    return $authHeader.Substring(7).Trim()
  }
  return ""
}

function Get-AuthenticatedSession($Req) {
  $token = Get-BearerToken $Req
  if (-not $token -or -not $Sessions.ContainsKey($token)) { return $null }
  $s = $Sessions[$token]
  $now = [DateTime]::UtcNow
  if ($now -gt $s.expiresAt -or ($now - $s.lastActiveAt).TotalMinutes -gt $IdleMinutes) {
    $Sessions.Remove($token)
    return $null
  }
  $authUsers = Load-AuthUsers
  $user = $authUsers | Where-Object { $_.id -eq $s.userId } | Select-Object -First 1
  if ($null -eq $user) {
    $Sessions.Remove($token)
    return $null
  }
  $s.lastActiveAt = $now
  return @{ token = $token; user = $user; session = $s }
}

function Revoke-UserSessions([string]$UserId, [string]$KeepToken = "") {
  $keys = @($Sessions.Keys)
  foreach ($k in $keys) {
    if ($Sessions[$k].userId -eq $UserId -and $k -ne $KeepToken) {
      $Sessions.Remove($k)
    }
  }
}

function Test-IsAllowedOrigin([string]$Origin) {
  if (-not $Origin) { return $false }
  return ($Origin -match '^https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?$')
}

function Apply-SecurityHeaders($Req, $Res) {
  $Res.Headers.Add("X-Content-Type-Options", "nosniff")
  $Res.Headers.Add("X-Frame-Options", "SAMEORIGIN")
  $Res.Headers.Add("Referrer-Policy", "same-origin")
  $Res.Headers.Add("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
  $Res.Headers.Add("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws: wss: https://generativelanguage.googleapis.com; object-src 'none'; base-uri 'self'; frame-ancestors 'self'")
  $origin = $Req.Headers["Origin"]
  if (Test-IsAllowedOrigin $origin) {
    $Res.Headers.Add("Access-Control-Allow-Origin", $origin)
    $Res.Headers.Add("Vary", "Origin")
  }
  $Res.Headers.Add("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
  $Res.Headers.Add("Access-Control-Allow-Headers", "Content-Type, Authorization")
}

function Send-JsonResponse($Res, [int]$StatusCode, $PayloadObj) {
  $json = if ($PayloadObj -is [string]) { $PayloadObj } else { $PayloadObj | ConvertTo-Json -Depth 20 -Compress }
  $buf = [System.Text.Encoding]::UTF8.GetBytes($json)
  $Res.StatusCode = $StatusCode
  $Res.ContentType = "application/json; charset=utf-8"
  $Res.Headers.Add("Cache-Control", "no-store")
  $Res.ContentLength64 = $buf.Length
  $Res.OutputStream.Write($buf, 0, $buf.Length)
  $Res.Close()
}

function Read-JsonRequest($Req) {
  if ($Req.ContentLength64 -gt $MaxBodyBytes) {
    throw "Payload acima do limite permitido (15 MB)."
  }
  $reader = New-Object System.IO.StreamReader($Req.InputStream, [System.Text.Encoding]::UTF8)
  $raw = $reader.ReadToEnd()
  $reader.Close()
  if ([System.Text.Encoding]::UTF8.GetByteCount($raw) -gt $MaxBodyBytes) {
    throw "Payload acima do limite permitido (15 MB)."
  }
  if (-not $raw) { return @{} }
  return ($raw | ConvertFrom-Json)
}

Initialize-AuthStore
Ensure-StateFile

$MimeMap = @{
  ".html" = "text/html; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".svg"  = "image/svg+xml"
  ".png"  = "image/png"
  ".jpg"  = "image/jpeg"
  ".webp" = "image/webp"
  ".ico"  = "image/x-icon"
  ".txt"  = "text/plain; charset=utf-8"
  ".webmanifest" = "application/manifest+json; charset=utf-8"
}

$listener = New-Object System.Net.HttpListener
$prefixLocal = "http://localhost:$Port/"
$listener.Prefixes.Add($prefixLocal)

try {
  $listener.Start()
} catch {
  Write-Host "[ERRO] Não foi possível iniciar na porta $Port. Verifique se outra instância já está rodando." -ForegroundColor Red
  exit 1
}

Write-Host "==============================================================" -ForegroundColor Cyan
Write-Host "  SISTEMA JIP 2027 — SERVIDOR SEGURO (AUTH + RBAC + SYNC)" -ForegroundColor Yellow
Write-Host "==============================================================" -ForegroundColor Cyan
Write-Host "  Tela de Login:  http://localhost:$Port/login.html" -ForegroundColor Green
Write-Host "  Hub Principal:  http://localhost:$Port/index.html" -ForegroundColor Green
Write-Host "  Modo Telão:     http://localhost:$Port/telao.html (público)" -ForegroundColor Green
Write-Host "  Pressione CTRL+C para encerrar." -ForegroundColor Gray
Write-Host "==============================================================" -ForegroundColor Cyan

try {
  while ($listener.IsListening) {
    $context = $listener.GetContext()
    $req = $context.Request
    $res = $context.Response
    Apply-SecurityHeaders $req $res

    if ($req.HttpMethod -eq "OPTIONS") {
      $res.StatusCode = 204
      $res.Close()
      continue
    }

    if ($req.HttpMethod -eq "POST" -and $req.Headers["Origin"] -and -not (Test-IsAllowedOrigin $req.Headers["Origin"])) {
      Send-JsonResponse $res 403 @{ ok=$false; error="Origem não autorizada para escrita." }
      continue
    }

    $path = [System.Uri]::UnescapeDataString($req.Url.AbsolutePath)

    # 1. Health Check
    if ($path -eq "/api/health" -and $req.HttpMethod -eq "GET") {
      Send-JsonResponse $res 200 @{ ok=$true; app="Sistema JIP 2027"; mode="powershell-secure" }
      continue
    }

    # 2. Login com Hash + Salt + Rate Limit
    if ($path -eq "/api/login" -and $req.HttpMethod -eq "POST") {
      try {
        $body = Read-JsonRequest $req
        $email = ([string]$body.email).Trim().ToLower()
        $pass = [string]$body.password
        if (-not $email -or -not $pass) {
          Send-JsonResponse $res 400 @{ ok=$false; error="Informe e-mail institucional e senha." }
          continue
        }

        $now = [DateTime]::UtcNow
        if ($LoginAttempts.ContainsKey($email)) {
          $att = $LoginAttempts[$email]
          if ($att.lockedUntil -and $now -lt $att.lockedUntil) {
            $waitSec = [Math]::Ceiling(($att.lockedUntil - $now).TotalSeconds)
            Send-JsonResponse $res 429 @{ ok=$false; error="Muitas tentativas incorretas. Aguarde $waitSec segundos para tentar novamente." }
            continue
          }
        }

        $authUsers = Load-AuthUsers
        $user = $authUsers | Where-Object { ([string]$_.email).ToLower() -eq $email } | Select-Object -First 1
        $valid = ($null -ne $user) -and (Test-Password $pass ([string]$user.passHash))

        if (-not $valid) {
          $cur = if ($LoginAttempts.ContainsKey($email)) { $LoginAttempts[$email] } else { @{ count=0; lockedUntil=$null } }
          $cur.count = [int]$cur.count + 1
          if ($cur.count -ge 5) {
            $cur.lockedUntil = $now.AddSeconds(30)
            $cur.count = 0
          }
          $LoginAttempts[$email] = $cur
          Send-JsonResponse $res 401 @{ ok=$false; error="E-mail ou senha inválidos." }
          continue
        }

        $LoginAttempts.Remove($email)
        if ([string]$user.passHash -like "sha256i`$$*") {
          $user.passHash = Hash-Password $pass
          Save-AuthUsers $authUsers
        }
        $token = "jip_" + (New-RandomHex 32)
        $Sessions[$token] = @{
          userId       = [string]$user.id
          createdAt    = $now
          lastActiveAt = $now
          expiresAt    = $now.AddHours($MaxSessionHours)
        }

        $st = Load-CloudState
        if ($null -ne $st.snapshot) {
          Append-ServerAuditLog $st ([string]$user.name) ([string]$user.role) "LOGIN" "Autenticação segura validada pelo servidor."
          Sync-SafeUsersIntoSnapshot $st $authUsers
          Save-CloudState $st
        }

        Send-JsonResponse $res 200 @{
          ok                 = $true
          token              = $token
          user               = (To-SafeUser $user)
          mustChangePassword = [bool]$user.mustChangePassword
        }
      } catch {
        Send-JsonResponse $res 400 @{ ok=$false; error="Requisição de login inválida." }
      }
      continue
    }

    # 3. Verificar Sessão Atual (/api/me)
    if ($path -eq "/api/me" -and $req.HttpMethod -eq "GET") {
      $auth = Get-AuthenticatedSession $req
      if ($null -eq $auth) {
        Send-JsonResponse $res 401 @{ ok=$false; error="Sessão expirada ou não autenticada." }
        continue
      }
      Send-JsonResponse $res 200 @{
        ok                 = $true
        user               = (To-SafeUser $auth.user)
        mustChangePassword = [bool]$auth.user.mustChangePassword
      }
      continue
    }

    # 4. Logout (/api/logout)
    if ($path -eq "/api/logout" -and $req.HttpMethod -eq "POST") {
      $token = Get-BearerToken $req
      if ($token -and $Sessions.ContainsKey($token)) {
        $Sessions.Remove($token)
      }
      Send-JsonResponse $res 200 @{ ok=$true }
      continue
    }

    # 5. Alterar Própria Senha (1º Acesso Obrigatório ou Minha Conta)
    if ($path -eq "/api/change-password" -and $req.HttpMethod -eq "POST") {
      $auth = Get-AuthenticatedSession $req
      if ($null -eq $auth) {
        Send-JsonResponse $res 401 @{ ok=$false; error="Sessão inválida. Faça login novamente." }
        continue
      }
      try {
        $body = Read-JsonRequest $req
        $currentPass = [string]$body.currentPassword
        $newPass = ([string]$body.newPassword).Trim()

        if ($newPass.Length -lt 6) {
          Send-JsonResponse $res 400 @{ ok=$false; error="A nova senha deve ter pelo menos 6 caracteres." }
          continue
        }

        $authUsers = Load-AuthUsers
        $target = $authUsers | Where-Object { $_.id -eq $auth.user.id } | Select-Object -First 1
        if ($null -eq $target) {
          Send-JsonResponse $res 404 @{ ok=$false; error="Usuário não encontrado." }
          continue
        }

        if (-not [bool]$target.mustChangePassword) {
          if (-not $currentPass -or -not (Test-Password $currentPass ([string]$target.passHash))) {
            Send-JsonResponse $res 403 @{ ok=$false; error="Senha atual incorreta." }
            continue
          }
        }

        if (Test-Password $newPass ([string]$target.passHash)) {
          Send-JsonResponse $res 400 @{ ok=$false; error="A nova senha pessoal deve ser diferente da senha anterior/provisória." }
          continue
        }

        $target.passHash = Hash-Password $newPass
        $target.mustChangePassword = $false
        $target.passwordUpdatedAt = (Get-Date).ToUniversalTime().ToString("o")
        Save-AuthUsers $authUsers
        Revoke-UserSessions ([string]$target.id) $auth.token

        $st = Load-CloudState
        if ($null -ne $st.snapshot) {
          Sync-SafeUsersIntoSnapshot $st $authUsers
          Append-ServerAuditLog $st ([string]$target.name) ([string]$target.role) "CHANGE_PASSWORD" "Definiu/alterou a própria senha pessoal com criptografia."
          $st.version = [int]$st.version + 1
          $st.updatedAt = (Get-Date).ToUniversalTime().ToString("o")
          Save-CloudState $st
        }

        Send-JsonResponse $res 200 @{ ok=$true; user=(To-SafeUser $target); mustChangePassword=$false }
      } catch {
        Send-JsonResponse $res 400 @{ ok=$false; error="Erro ao atualizar senha." }
      }
      continue
    }

    # 6. Gestão de Usuários RBAC — Exclusivo Master (/api/users/*)
    if ($path -eq "/api/users/save" -and $req.HttpMethod -eq "POST") {
      $auth = Get-AuthenticatedSession $req
      if ($null -eq $auth -or -not (Test-IsMaster $auth.user) -or [bool]$auth.user.mustChangePassword) {
        Send-JsonResponse $res 403 @{ ok=$false; error="Apenas Administrador Master autenticado pode gerenciar usuários." }
        continue
      }
      try {
        $body = Read-JsonRequest $req
        $uid = ([string]$body.id).Trim()
        $name = ([string]$body.name).Trim()
        $email = ([string]$body.email).Trim().ToLower()
        $role = ([string]$body.role).Trim()
        $roleLabel = ([string]$body.roleLabel).Trim()
        $provPass = ([string]$body.provisionalPassword).Trim()
        $cats = @($body.categories)

        if (-not $name -or -not $email -or $cats.Count -eq 0) {
          Send-JsonResponse $res 400 @{ ok=$false; error="Preencha nome, e-mail e ao menos uma categoria." }
          continue
        }

        $authUsers = Load-AuthUsers
        $dup = $authUsers | Where-Object { ([string]$_.email).ToLower() -eq $email -and $_.id -ne $uid } | Select-Object -First 1
        if ($null -ne $dup) {
          Send-JsonResponse $res 409 @{ ok=$false; error="Já existe outro operador cadastrado com este e-mail." }
          continue
        }

        $nowIso = (Get-Date).ToUniversalTime().ToString("o")
        $savedUser = $null

        if ($uid) {
          $existing = $authUsers | Where-Object { $_.id -eq $uid } | Select-Object -First 1
          if ($null -eq $existing) {
            Send-JsonResponse $res 404 @{ ok=$false; error="Operador não encontrado." }
            continue
          }
          $masterCount = @($authUsers | Where-Object { Test-IsMaster $_ }).Count
          if ((Test-IsMaster $existing) -and -not ($cats -contains "administracao") -and $masterCount -le 1) {
            Send-JsonResponse $res 400 @{ ok=$false; error="Não é possível remover acesso Master do único administrador ativo." }
            continue
          }
          $existing.name = $name
          $existing.email = $email
          $existing.role = $role
          $existing.roleLabel = $roleLabel
          $existing.categories = $cats
          if ($provPass) {
            if ($provPass.Length -lt 6) {
              Send-JsonResponse $res 400 @{ ok=$false; error="A senha provisória deve ter ao menos 6 caracteres." }
              continue
            }
            $existing.passHash = Hash-Password $provPass
            $existing.mustChangePassword = $true
            $existing.passwordUpdatedAt = $nowIso
            Revoke-UserSessions ([string]$existing.id)
          }
          $savedUser = $existing
        } else {
          if ($provPass.Length -lt 6) {
            Send-JsonResponse $res 400 @{ ok=$false; error="Defina uma senha provisória de ao menos 6 caracteres para o 1º acesso." }
            continue
          }
          $newU = [PSCustomObject]@{
            id                 = "usr_" + [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
            name               = $name
            email              = $email
            role               = $role
            roleLabel          = $roleLabel
            categories         = $cats
            passHash           = Hash-Password $provPass
            mustChangePassword = $true
            passwordUpdatedAt  = $nowIso
          }
          $authUsers = @($authUsers) + @($newU)
          $savedUser = $newU
        }

        Save-AuthUsers $authUsers
        $st = Load-CloudState
        if ($null -ne $st.snapshot) {
          Sync-SafeUsersIntoSnapshot $st $authUsers
          $act = if ($uid) { "EDIT_USER_RBAC" } else { "ADD_USER" }
          Append-ServerAuditLog $st ([string]$auth.user.name) ([string]$auth.user.role) $act "Salvou operador $name ($roleLabel)."
          $st.version = [int]$st.version + 1
          $st.updatedAt = $nowIso
          Save-CloudState $st
        }

        Send-JsonResponse $res 200 @{
          ok    = $true
          user  = (To-SafeUser $savedUser)
          users = @($authUsers | ForEach-Object { To-SafeUser $_ })
        }
      } catch {
        Send-JsonResponse $res 400 @{ ok=$false; error="Erro ao salvar operador." }
      }
      continue
    }

    if ($path -eq "/api/users/reset-password" -and $req.HttpMethod -eq "POST") {
      $auth = Get-AuthenticatedSession $req
      if ($null -eq $auth -or -not (Test-IsMaster $auth.user) -or [bool]$auth.user.mustChangePassword) {
        Send-JsonResponse $res 403 @{ ok=$false; error="Apenas Administrador Master pode redefinir senhas provisórias." }
        continue
      }
      try {
        $body = Read-JsonRequest $req
        $uid = ([string]$body.id).Trim()
        $provPass = ([string]$body.provisionalPassword).Trim()
        if (-not $uid -or $provPass.Length -lt 6) {
          Send-JsonResponse $res 400 @{ ok=$false; error="Informe uma senha provisória de pelo menos 6 caracteres." }
          continue
        }
        $authUsers = Load-AuthUsers
        $target = $authUsers | Where-Object { $_.id -eq $uid } | Select-Object -First 1
        if ($null -eq $target) {
          Send-JsonResponse $res 404 @{ ok=$false; error="Usuário não encontrado." }
          continue
        }
        $nowIso = (Get-Date).ToUniversalTime().ToString("o")
        $target.passHash = Hash-Password $provPass
        $target.mustChangePassword = $true
        $target.passwordUpdatedAt = $nowIso
        Save-AuthUsers $authUsers
        Revoke-UserSessions ([string]$target.id)

        $st = Load-CloudState
        if ($null -ne $st.snapshot) {
          Sync-SafeUsersIntoSnapshot $st $authUsers
          Append-ServerAuditLog $st ([string]$auth.user.name) ([string]$auth.user.role) "RESET_PROVISIONAL_PASS" "Gerou senha provisória (troca obrigatória no 1º acesso) para $($target.name)."
          $st.version = [int]$st.version + 1
          $st.updatedAt = $nowIso
          Save-CloudState $st
        }

        Send-JsonResponse $res 200 @{ ok=$true; users=@($authUsers | ForEach-Object { To-SafeUser $_ }) }
      } catch {
        Send-JsonResponse $res 400 @{ ok=$false; error="Erro ao redefinir senha provisória." }
      }
      continue
    }

    if ($path -eq "/api/users/delete" -and $req.HttpMethod -eq "POST") {
      $auth = Get-AuthenticatedSession $req
      if ($null -eq $auth -or -not (Test-IsMaster $auth.user) -or [bool]$auth.user.mustChangePassword) {
        Send-JsonResponse $res 403 @{ ok=$false; error="Apenas Administrador Master pode remover usuários." }
        continue
      }
      try {
        $body = Read-JsonRequest $req
        $uid = ([string]$body.id).Trim()
        if ($uid -eq "usr_master" -or $uid -eq $auth.user.id) {
          Send-JsonResponse $res 400 @{ ok=$false; error="Esta conta protegida não pode ser removida." }
          continue
        }
        $authUsers = Load-AuthUsers
        $target = $authUsers | Where-Object { $_.id -eq $uid } | Select-Object -First 1
        if ($null -eq $target) {
          Send-JsonResponse $res 404 @{ ok=$false; error="Usuário não encontrado." }
          continue
        }
        $masterCount = @($authUsers | Where-Object { Test-IsMaster $_ }).Count
        if ((Test-IsMaster $target) -and $masterCount -le 1) {
          Send-JsonResponse $res 400 @{ ok=$false; error="Não é possível excluir o único Master ativo." }
          continue
        }
        $remaining = @($authUsers | Where-Object { $_.id -ne $uid })
        Save-AuthUsers $remaining
        Revoke-UserSessions $uid

        $st = Load-CloudState
        if ($null -ne $st.snapshot) {
          Sync-SafeUsersIntoSnapshot $st $remaining
          Append-ServerAuditLog $st ([string]$auth.user.name) ([string]$auth.user.role) "DELETE_USER" "Removeu operador $($target.name) ($($target.email))."
          $st.version = [int]$st.version + 1
          $st.updatedAt = (Get-Date).ToUniversalTime().ToString("o")
          Save-CloudState $st
        }

        Send-JsonResponse $res 200 @{ ok=$true; users=@($remaining | ForEach-Object { To-SafeUser $_ }) }
      } catch {
        Send-JsonResponse $res 400 @{ ok=$false; error="Erro ao excluir operador." }
      }
      continue
    }

    # 7. Endpoint Público Somente-Leitura para Modo Telão (/api/public-live — DTO minimizado, sem PII/assinaturas)
    if ($path -eq "/api/public-live" -and $req.HttpMethod -eq "GET") {
      $st = Load-CloudState
      $pubSnap = $null
      if ($null -ne $st.snapshot) {
        $pubMatches = @()
        foreach ($m in @($st.snapshot.matches)) {
          if ($null -eq $m) { continue }
          $pubEvents = @()
          if ($null -ne $m.events) {
            foreach ($ev in @($m.events)) {
              if ($null -eq $ev) { continue }
              $pubEvents += [PSCustomObject]@{
                id          = $ev.id
                type        = $ev.type
                team        = $ev.team
                teamId      = $ev.teamId
                minute      = $ev.minute
                period      = $ev.period
                athleteName = if ($ev.athleteName) { $ev.athleteName } else { "" }
                points      = $ev.points
              }
            }
          }
          $pubMatches += [PSCustomObject]@{
            id               = $m.id
            competition      = $m.competition
            modality         = $m.modality
            gender           = $m.gender
            grade            = $m.grade
            category         = $m.category
            phase            = $m.phase
            bracketSlot      = $m.bracketSlot
            teamA            = $m.teamA
            teamB            = $m.teamB
            scoreA           = $m.scoreA
            scoreB           = $m.scoreB
            woWinner         = $m.woWinner
            day              = $m.day
            time             = $m.time
            venue            = $m.venue
            status           = $m.status
            currentPeriod    = $m.currentPeriod
            clockSeconds     = $m.clockSeconds
            clockRunning     = [bool]$m.clockRunning
            periodScores     = $m.periodScores
            stoppageByPeriod = $m.stoppageByPeriod
            penalties        = $m.penalties
            blueCardTimers   = $m.blueCardTimers
            redCardTimers    = $m.redCardTimers
            mvp              = $m.mvp
            finalizedAt      = $m.finalizedAt
            referee          = if ($m.referee) { $m.referee } else { "" }
            events           = $pubEvents
          }
        }
        $pubSnap = [PSCustomObject]@{
          meta         = $st.snapshot.meta
          catalog      = $st.snapshot.catalog
          teamProfiles = $st.snapshot.teamProfiles
          matches      = $pubMatches
          gincana      = $st.snapshot.gincana
          podiums      = $st.snapshot.podiums
          awards       = if ($st.snapshot.awards) { $st.snapshot.awards } else { @() }
        }
      }
      Send-JsonResponse $res 200 @{
        version        = [int]$st.version
        updatedAt      = $st.updatedAt
        liveState      = $st.liveState
        lastEvent      = $st.lastEvent
        publicSnapshot = $pubSnap
      }
      continue
    }

    # 8. Estado Completo Autenticado (/api/state) — ZERO senhas/hashes
    if ($path -eq "/api/state" -and $req.HttpMethod -eq "GET") {
      $auth = Get-AuthenticatedSession $req
      if ($null -eq $auth) {
        Send-JsonResponse $res 401 @{ ok=$false; error="Autenticação obrigatória para acessar os dados do torneio." }
        continue
      }
      $st = Load-CloudState
      $authUsers = Load-AuthUsers
      if ($null -ne $st.snapshot) {
        Sync-SafeUsersIntoSnapshot $st $authUsers
      }
      Send-JsonResponse $res 200 $st
      continue
    }

    # 9. Sincronização Autenticada com Proteção RBAC (/api/sync)
    if ($path -eq "/api/sync" -and $req.HttpMethod -eq "POST") {
      $auth = Get-AuthenticatedSession $req
      if ($null -eq $auth) {
        Send-JsonResponse $res 401 @{ ok=$false; error="Autenticação obrigatória para sincronizar alterações." }
        continue
      }
      if ([bool]$auth.user.mustChangePassword) {
        Send-JsonResponse $res 403 @{ ok=$false; error="Defina sua senha pessoal antes de operar o sistema." }
        continue
      }
      try {
        $incoming = Read-JsonRequest $req
        $current = Load-CloudState
        $authUsers = Load-AuthUsers
        $ver = [int]($current.version) + 1

        $syncType = ([string]$incoming.type).ToUpper()
        $fullReplaceTypes = @("FACTORY_RESET_ALL", "RESTORE_BACKUP", "RESET_RESULTS", "RELOAD_SIMULATION", "INIT", "INIT_SNAPSHOT")
        $baseVer = if ($null -ne $incoming.baseVersion) { [int]$incoming.baseVersion } else { [int]($current.version) }
        $isStaleMerge = ($null -ne $current.snapshot) -and ($syncType -notin $fullReplaceTypes) -and ($baseVer -gt 0) -and ($baseVer -lt [int]($current.version))

        if ($isStaleMerge) {
          # Mesclagem por partida e seções alteradas: preserva alterações feitas por outros tablets enquanto este estava offline
          $nextSnapshot = $current.snapshot
          if ($null -ne $incoming.changedMatches -and @($incoming.changedMatches).Count -gt 0) {
            $matchMap = [ordered]@{}
            foreach ($em in @($nextSnapshot.matches)) {
              if ($null -ne $em -and $em.id) { $matchMap[[string]$em.id] = $em }
            }
            foreach ($cm in @($incoming.changedMatches)) {
              if ($null -ne $cm -and $cm.id) { $matchMap[[string]$cm.id] = $cm }
            }
            if ($null -ne $incoming.removedMatchIds) {
              foreach ($rid in @($incoming.removedMatchIds)) {
                if ($rid -and $matchMap.Contains([string]$rid)) { $matchMap.Remove([string]$rid) }
              }
            }
            $nextSnapshot | Add-Member -NotePropertyName "matches" -NotePropertyValue @($matchMap.Values) -Force
          } elseif ($null -ne $incoming.removedMatchIds -and @($incoming.removedMatchIds).Count -gt 0) {
            $remSet = @($incoming.removedMatchIds | ForEach-Object { [string]$_ })
            $kept = @($nextSnapshot.matches | Where-Object { $_ -and ([string]$_.id -notin $remSet) })
            $nextSnapshot | Add-Member -NotePropertyName "matches" -NotePropertyValue $kept -Force
          }

          if ($null -ne $incoming.changedSections -and $null -ne $incoming.snapshot) {
            $allowedSecs = @("athletes", "catalog", "teamProfiles", "gincana", "gincanaEntries", "podiums", "awards", "suspensions", "servedSuspensions", "changeRequests")
            foreach ($sec in @($incoming.changedSections)) {
              $sName = [string]$sec
              if (($sName -in $allowedSecs) -and ($null -ne $incoming.snapshot.$sName)) {
                $nextSnapshot | Add-Member -NotePropertyName $sName -NotePropertyValue $incoming.snapshot.$sName -Force
              }
            }
          }

          if ($null -ne $incoming.snapshot -and $null -ne $incoming.snapshot.auditLogs) {
            $logMap = [ordered]@{}
            foreach ($lg in @($nextSnapshot.auditLogs)) {
              if ($null -ne $lg -and $lg.id) { $logMap[[string]$lg.id] = $lg }
            }
            foreach ($lg in @($incoming.snapshot.auditLogs)) {
              if ($null -ne $lg -and $lg.id -and -not $logMap.Contains([string]$lg.id)) { $logMap[[string]$lg.id] = $lg }
            }
            $mergedLogs = @($logMap.Values | Sort-Object { [string]$_.timestamp } -Descending | Select-Object -First 500)
            $nextSnapshot | Add-Member -NotePropertyName "auditLogs" -NotePropertyValue $mergedLogs -Force
          }
        } else {
          $nextSnapshot = if ($null -ne $incoming.snapshot) { $incoming.snapshot } else { $current.snapshot }
        }

        # Proteção RBAC no servidor: Orientador só pode enviar REQUEST_CHANGE para changeRequests
        $isOrientador = ([string]$auth.user.role -eq "orientador")
        if ($isOrientador) {
          $oriType = ([string]$incoming.type).ToUpper()
          $oriSecs = if ($null -ne $incoming.changedSections) { @($incoming.changedSections | ForEach-Object { [string]$_ }) } else { @() }
          $oriMatches = ($null -ne $incoming.changedMatches -and @($incoming.changedMatches).Count -gt 0) -or ($null -ne $incoming.removedMatchIds -and @($incoming.removedMatchIds).Count -gt 0)
          if ($oriType -ne "REQUEST_CHANGE" -or $oriSecs.Count -ne 1 -or $oriSecs[0] -ne "changeRequests" -or $oriMatches) {
            Send-JsonResponse $res 403 @{ ok=$false; error="Perfil Orientador só pode enviar solicitações de alteração para aprovação." }
            continue
          }
          $safeSnap = if ($null -ne $current.snapshot) { $current.snapshot } else { $nextSnapshot }
          $reqMap = [ordered]@{}
          if ($null -ne $safeSnap.changeRequests) {
            foreach ($rq in @($safeSnap.changeRequests)) {
              if ($null -ne $rq -and $rq.id) { $reqMap[[string]$rq.id] = $rq }
            }
          }
          if ($null -ne $incoming.snapshot -and $null -ne $incoming.snapshot.changeRequests) {
            foreach ($rq in @($incoming.snapshot.changeRequests)) {
              if ($null -ne $rq -and $rq.id -and -not $reqMap.Contains([string]$rq.id)) {
                $rq | Add-Member -NotePropertyName "status" -NotePropertyValue "pendente" -Force
                $rq | Add-Member -NotePropertyName "requestedBy" -NotePropertyValue ([string]$auth.user.name) -Force
                $rq | Add-Member -NotePropertyName "requestedById" -NotePropertyValue ([string]$auth.user.id) -Force
                $rq | Add-Member -NotePropertyName "requestedByRole" -NotePropertyValue ([string]$auth.user.role) -Force
                $rq | Add-Member -NotePropertyName "reviewedBy" -NotePropertyValue "" -Force
                $rq | Add-Member -NotePropertyName "reviewedAt" -NotePropertyValue "" -Force
                $reqMap[[string]$rq.id] = $rq
              }
            }
          }
          $mergedReqs = @($reqMap.Values | Sort-Object { [string]$_.requestedAt } -Descending | Select-Object -First 200)
          $safeSnap | Add-Member -NotePropertyName "changeRequests" -NotePropertyValue $mergedReqs -Force
          $nextSnapshot = $safeSnap
        }
        if (-not (Test-IsMaster $auth.user)) {
          $syncType = ([string]$incoming.type).ToUpper()
          if ($syncType -in @("FACTORY_RESET_ALL", "RESTORE_BACKUP", "RESET_RESULTS")) {
            Send-JsonResponse $res 403 @{ ok=$false; error="Operação destrutiva restrita ao Administrador Master." }
            continue
          }
          if ($null -ne $nextSnapshot -and $null -ne $current.snapshot) {
            $oldAthCount = if ($null -ne $current.snapshot.athletes) { @($current.snapshot.athletes).Count } else { 0 }
            $newAthCount = if ($null -ne $nextSnapshot.athletes) { @($nextSnapshot.athletes).Count } else { 0 }
            $oldMatCount = if ($null -ne $current.snapshot.matches) { @($current.snapshot.matches).Count } else { 0 }
            $newMatCount = if ($null -ne $nextSnapshot.matches) { @($nextSnapshot.matches).Count } else { 0 }
            $wantsEmpty = ($null -ne $nextSnapshot.catalog -and [bool]$nextSnapshot.catalog.allowEmpty)
            if ($wantsEmpty -or ($oldAthCount -gt 0 -and $newAthCount -eq 0) -or ($oldMatCount -gt 0 -and $newMatCount -eq 0)) {
              Send-JsonResponse $res 403 @{ ok=$false; error="Apenas Administrador Master pode zerar atletas, partidas ou o catálogo." }
              continue
            }
          }

          # Imutabilidade de súmulas finalizadas para não-Master (retificação exclusiva do Master)
          if ($null -ne $current.snapshot) {
            $curMatchMapAll = @{}
            foreach ($em in @($current.snapshot.matches)) {
              if ($null -ne $em -and $em.id) { $curMatchMapAll[[string]$em.id] = $em }
            }
            $finTamperedId = $null
            $checkFinList = if ($null -ne $incoming.changedMatches -and @($incoming.changedMatches).Count -gt 0) {
              @($incoming.changedMatches)
            } elseif ($syncType -ne "LIVE_EVENT" -and $null -ne $incoming.snapshot -and $null -ne $incoming.snapshot.matches) {
              @($incoming.snapshot.matches)
            } else { @() }
            foreach ($cm in $checkFinList) {
              if ($null -eq $cm -or -not $cm.id) { continue }
              $mid = [string]$cm.id
              if ($curMatchMapAll.ContainsKey($mid) -and [string]$curMatchMapAll[$mid].status -eq "finalizada") {
                $ex = $curMatchMapAll[$mid]
                foreach ($pk in @("status","scoreA","scoreB","woWinner","periodScores","events","signatures","observations","finalizedAt","mvp")) {
                  $v1 = ($ex.$pk | ConvertTo-Json -Depth 8 -Compress)
                  $v2 = ($cm.$pk | ConvertTo-Json -Depth 8 -Compress)
                  if ($v1 -ne $v2) { $finTamperedId = $mid; break }
                }
                if ($finTamperedId) { break }
              }
            }
            if ($finTamperedId) {
              Send-JsonResponse $res 403 @{ ok=$false; error="Retificação de súmula finalizada ($finTamperedId) é exclusiva do Administrador Master." }
              continue
            }
          }

          # Proteção RBAC por partida: perfil Árbitro só pode alterar partidas designadas à sua conta
          if (-not (Test-CanManageAllMatches $auth.user) -and $null -ne $current.snapshot) {
            if ($null -ne $incoming.removedMatchIds -and @($incoming.removedMatchIds).Count -gt 0) {
              Send-JsonResponse $res 403 @{ ok=$false; error="Perfil Árbitro não tem permissão para excluir partidas." }
              continue
            }
            if ($null -ne $incoming.changedSections -and @($incoming.changedSections).Count -gt 0) {
              Send-JsonResponse $res 403 @{ ok=$false; error="Perfil Árbitro não tem permissão para alterar cadastros, classificação, Gincana ou suspensões." }
              continue
            }
            $curMatchMap = @{}
            foreach ($em in @($current.snapshot.matches)) {
              if ($null -ne $em -and $em.id) { $curMatchMap[[string]$em.id] = $em }
            }
            $arbBlocked = $false
            $arbErr = ""
            if ($null -ne $incoming.changedMatches -and @($incoming.changedMatches).Count -gt 0) {
              foreach ($cm in @($incoming.changedMatches)) {
                if ($null -eq $cm -or -not $cm.id) { continue }
                $mid = [string]$cm.id
                if (-not $curMatchMap.ContainsKey($mid)) {
                  $arbBlocked = $true; $arbErr = "Perfil Árbitro não pode criar novas partidas ($mid)."; break
                }
                $ex = $curMatchMap[$mid]
                if (-not (Test-IsMatchAssignedToUser $ex $auth.user) -and -not (Test-OnlyKnockoutSlotAdvanced $ex $cm)) {
                  $arbBlocked = $true; $arbErr = "Acesso negado: você não está escalado para arbitrar a partida $mid."; break
                }
              }
            } elseif ($syncType -eq "LIVE_EVENT" -and $null -ne $incoming.liveState -and $incoming.liveState.matchId) {
              $lmid = [string]$incoming.liveState.matchId
              if ($curMatchMap.ContainsKey($lmid) -and -not (Test-IsMatchAssignedToUser $curMatchMap[$lmid] $auth.user)) {
                $arbBlocked = $true; $arbErr = "Acesso negado: você não está escalado para transmitir a partida $lmid."
              }
            } elseif ($syncType -ne "LIVE_EVENT" -and $null -ne $incoming.snapshot -and $null -ne $incoming.snapshot.matches) {
              foreach ($im in @($incoming.snapshot.matches)) {
                if ($null -eq $im -or -not $im.id) { continue }
                $mid = [string]$im.id
                if ($curMatchMap.ContainsKey($mid)) {
                  $ex = $curMatchMap[$mid]
                  if (-not (Test-IsMatchAssignedToUser $ex $auth.user) -and -not (Test-OnlyKnockoutSlotAdvanced $ex $im)) {
                    $arbBlocked = $true; $arbErr = "Acesso negado: tentativa de alterar partida não designada ($mid)."; break
                  }
                }
              }
            }
            if ($arbBlocked) {
              Send-JsonResponse $res 403 @{ ok=$false; error=$arbErr }
              continue
            }
          }
        }

        if ($null -ne $nextSnapshot) {
          # Sempre preserva a lista oficial de usuários sanitizada do servidor (nunca aceita pass/passHash via sync)
          $safeUsers = @($authUsers | ForEach-Object { To-SafeUser $_ })
          $nextSnapshot | Add-Member -NotePropertyName "users" -NotePropertyValue $safeUsers -Force

          # Não-Master: auditLogs em modo append-only com actor/role autenticados pelo servidor
          if (-not (Test-IsMaster $auth.user) -and $null -ne $current.snapshot -and $null -ne $current.snapshot.auditLogs) {
            $logMap = @{}
            foreach ($lg in @($current.snapshot.auditLogs)) {
              if ($null -ne $lg -and $lg.id) { $logMap[[string]$lg.id] = $lg }
            }
            if ($null -ne $nextSnapshot.auditLogs) {
              foreach ($lg in @($nextSnapshot.auditLogs)) {
                if ($null -ne $lg -and $lg.id -and -not $logMap.ContainsKey([string]$lg.id)) {
                  $lg | Add-Member -NotePropertyName "actor" -NotePropertyValue ([string]$auth.user.name) -Force
                  $lg | Add-Member -NotePropertyName "role" -NotePropertyValue ([string]$auth.user.role) -Force
                  $logMap[[string]$lg.id] = $lg
                }
              }
            }
            $mergedLogs = @($logMap.Values | Sort-Object { [string]$_.timestamp } -Descending | Select-Object -First 500)
            $nextSnapshot | Add-Member -NotePropertyName "auditLogs" -NotePropertyValue $mergedLogs -Force
          }
        }

        $newState = [PSCustomObject]@{
          version   = $ver
          updatedAt = (Get-Date).ToUniversalTime().ToString("o")
          snapshot  = $nextSnapshot
          liveState = if ($null -ne $incoming.liveState) { $incoming.liveState } else { $current.liveState }
          lastEvent = if ($null -ne $incoming.payload) { $incoming.payload } else { $current.lastEvent }
        }
        Save-CloudState $newState
        Send-JsonResponse $res 200 $(if ($isStaleMerge) { @{ ok=$true; version=$ver; merged=$true; snapshot=$nextSnapshot } } else { @{ ok=$true; version=$ver } })
      } catch {
        Send-JsonResponse $res 400 @{ ok=$false; error="Payload inválido ou acima do limite." }
      }
      continue
    }

    # 9B. Central de Backups no Disco do Servidor — Exclusivo Master (/api/backups/*)
    if ($path -eq "/api/backups/list" -and $req.HttpMethod -eq "GET") {
      $auth = Get-AuthenticatedSession $req
      if ($null -eq $auth -or -not (Test-IsMaster $auth.user) -or [bool]$auth.user.mustChangePassword) {
        Send-JsonResponse $res 403 @{ ok=$false; error="Apenas Administrador Master autenticado pode listar backups do servidor." }
        continue
      }
      try {
        $files = @(Get-ChildItem -Path $BackupsDir -Filter "*.json" -File -ErrorAction SilentlyContinue | Sort-Object LastWriteTimeUtc -Descending)
        $list = @()
        foreach ($f in $files) {
          $label = $f.BaseName
          $kind = "manual"
          $createdBy = "-"
          $athletesCount = 0
          $matchesCount = 0
          try {
            $raw = [System.IO.File]::ReadAllText($f.FullName, [System.Text.Encoding]::UTF8)
            $parsed = $raw | ConvertFrom-Json
            if ($null -ne $parsed.backupMeta) {
              if ($parsed.backupMeta.label) { $label = [string]$parsed.backupMeta.label }
              if ($parsed.backupMeta.kind) { $kind = [string]$parsed.backupMeta.kind }
              if ($parsed.backupMeta.exportedBy) { $createdBy = [string]$parsed.backupMeta.exportedBy }
            }
            if ($null -ne $parsed.athletes) { $athletesCount = @($parsed.athletes).Count }
            if ($null -ne $parsed.matches) { $matchesCount = @($parsed.matches).Count }
          } catch {}
          $list += [PSCustomObject]@{
            filename      = $f.Name
            sizeKb        = [Math]::Max(1, [Math]::Round($f.Length / 1024))
            modifiedAt    = $f.LastWriteTimeUtc.ToString("o")
            label         = $label
            kind          = $kind
            createdBy     = $createdBy
            athletesCount = $athletesCount
            matchesCount  = $matchesCount
          }
        }
        Send-JsonResponse $res 200 @{ ok=$true; backups=$list; dir="data/backups/" }
      } catch {
        Send-JsonResponse $res 500 @{ ok=$false; error="Erro ao listar backups no disco do servidor." }
      }
      continue
    }

    if ($path -eq "/api/backups/save" -and $req.HttpMethod -eq "POST") {
      $auth = Get-AuthenticatedSession $req
      if ($null -eq $auth -or -not (Test-IsMaster $auth.user) -or [bool]$auth.user.mustChangePassword) {
        Send-JsonResponse $res 403 @{ ok=$false; error="Apenas Administrador Master autenticado pode gravar backups no servidor." }
        continue
      }
      try {
        $body = Read-JsonRequest $req
        $label = if ($null -ne $body -and $body.label) { ([string]$body.label).Trim() } else { "Backup Manual" }
        $kind = if ($null -ne $body -and $body.kind -eq "auto") { "auto" } else { "manual" }
        $st = Load-CloudState
        $snapToSave = if ($null -ne $body -and $null -ne $body.snapshot) { $body.snapshot } else { $st.snapshot }
        if ($null -eq $snapToSave) {
          Send-JsonResponse $res 400 @{ ok=$false; error="Nenhum estado disponível para backup no servidor." }
          continue
        }
        $saved = Save-ServerBackupFile $snapToSave $label ([string]$auth.user.name) $kind
        if ($null -ne $st.snapshot) {
          Append-ServerAuditLog $st ([string]$auth.user.name) ([string]$auth.user.role) "SERVER_BACKUP_SAVE" "Gravou backup no servidor: $($saved.filename) ($label)."
          Save-CloudState $st
        }
        Send-JsonResponse $res 200 @{ ok=$true; backup=$saved }
      } catch {
        Send-JsonResponse $res 400 @{ ok=$false; error="Erro ao salvar backup no servidor." }
      }
      continue
    }

    if ($path -eq "/api/backups/restore" -and $req.HttpMethod -eq "POST") {
      $auth = Get-AuthenticatedSession $req
      if ($null -eq $auth -or -not (Test-IsMaster $auth.user) -or [bool]$auth.user.mustChangePassword) {
        Send-JsonResponse $res 403 @{ ok=$false; error="Apenas Administrador Master autenticado pode restaurar backups do servidor." }
        continue
      }
      try {
        $body = Read-JsonRequest $req
        $fname = ([string]$body.filename).Trim()
        $mode = if ($body.mode) { ([string]$body.mode).Trim() } else { "full" }
        $targetPath = Resolve-SafeBackupPath $fname
        if (-not $targetPath -or -not (Test-Path $targetPath -PathType Leaf)) {
          Send-JsonResponse $res 404 @{ ok=$false; error="Arquivo de backup não encontrado no servidor." }
          continue
        }

        $current = Load-CloudState
        # Cria automaticamente um ponto de segurança antes de sobrescrever
        if ($null -ne $current.snapshot) {
          $null = Save-ServerBackupFile $current.snapshot "Auto pre-restore ($fname)" ([string]$auth.user.name) "auto"
        }

        $raw = [System.IO.File]::ReadAllText($targetPath, [System.Text.Encoding]::UTF8)
        $incoming = $raw | ConvertFrom-Json
        $incoming.PSObject.Properties.Remove("backupMeta")

        $authUsers = Load-AuthUsers
        $safeUsers = @($authUsers | ForEach-Object { To-SafeUser $_ })

        $nextSnap = $current.snapshot
        if ($mode -eq "full" -or $null -eq $nextSnap) {
          $nextSnap = $incoming
        } elseif ($mode -eq "results_only") {
          if ($null -ne $incoming.matches) { $nextSnap | Add-Member -NotePropertyName "matches" -NotePropertyValue $incoming.matches -Force }
          if ($null -ne $incoming.podiums) { $nextSnap | Add-Member -NotePropertyName "podiums" -NotePropertyValue $incoming.podiums -Force }
          if ($null -ne $incoming.gincana) { $nextSnap | Add-Member -NotePropertyName "gincana" -NotePropertyValue $incoming.gincana -Force }
          if ($null -ne $incoming.suspensions) { $nextSnap | Add-Member -NotePropertyName "suspensions" -NotePropertyValue $incoming.suspensions -Force }
          if ($null -ne $incoming.servedSuspensions) { $nextSnap | Add-Member -NotePropertyName "servedSuspensions" -NotePropertyValue $incoming.servedSuspensions -Force }
        } elseif ($mode -eq "rosters_only") {
          if ($null -ne $incoming.athletes) { $nextSnap | Add-Member -NotePropertyName "athletes" -NotePropertyValue $incoming.athletes -Force }
          if ($null -ne $incoming.teamProfiles) { $nextSnap | Add-Member -NotePropertyName "teamProfiles" -NotePropertyValue $incoming.teamProfiles -Force }
          if ($null -ne $incoming.catalog) { $nextSnap | Add-Member -NotePropertyName "catalog" -NotePropertyValue $incoming.catalog -Force }
        } else {
          Send-JsonResponse $res 400 @{ ok=$false; error="Modo de restauração inválido." }
          continue
        }

        # Sempre preserva usuários oficiais do servidor (nunca restaura senhas/hashes de backups)
        $nextSnap | Add-Member -NotePropertyName "users" -NotePropertyValue $safeUsers -Force

        $ver = [int]($current.version) + 1
        $newState = [PSCustomObject]@{
          version   = $ver
          updatedAt = (Get-Date).ToUniversalTime().ToString("o")
          snapshot  = $nextSnap
          liveState = if ($mode -ne "rosters_only" -and $null -ne $incoming.liveState) { $incoming.liveState } else { $current.liveState }
          lastEvent = @{ type = "SERVER_BACKUP_RESTORE"; filename = $fname; mode = $mode }
        }
        Append-ServerAuditLog $newState ([string]$auth.user.name) ([string]$auth.user.role) "SERVER_BACKUP_RESTORE" "Restaurou backup do servidor ($fname, modo: $mode)."
        Save-CloudState $newState

        Send-JsonResponse $res 200 @{ ok=$true; version=$ver; snapshot=$newState.snapshot }
      } catch {
        Send-JsonResponse $res 400 @{ ok=$false; error="Erro ao restaurar backup do servidor." }
      }
      continue
    }

    if ($path -eq "/api/backups/delete" -and $req.HttpMethod -eq "POST") {
      $auth = Get-AuthenticatedSession $req
      if ($null -eq $auth -or -not (Test-IsMaster $auth.user) -or [bool]$auth.user.mustChangePassword) {
        Send-JsonResponse $res 403 @{ ok=$false; error="Apenas Administrador Master autenticado pode excluir backups do servidor." }
        continue
      }
      try {
        $body = Read-JsonRequest $req
        $fname = ([string]$body.filename).Trim()
        $targetPath = Resolve-SafeBackupPath $fname
        if (-not $targetPath -or -not (Test-Path $targetPath -PathType Leaf)) {
          Send-JsonResponse $res 404 @{ ok=$false; error="Backup não encontrado." }
          continue
        }
        Remove-Item -Path $targetPath -Force
        $st = Load-CloudState
        if ($null -ne $st.snapshot) {
          Append-ServerAuditLog $st ([string]$auth.user.name) ([string]$auth.user.role) "SERVER_BACKUP_DELETE" "Excluiu backup do servidor: $fname."
          Save-CloudState $st
        }
        Send-JsonResponse $res 200 @{ ok=$true }
      } catch {
        Send-JsonResponse $res 400 @{ ok=$false; error="Erro ao excluir backup do servidor." }
      }
      continue
    }

    # 9C. Assistente IA Gemini — Proxy Seguro no Servidor (/api/ai/*)
    if ($path -eq "/api/ai/config" -and $req.HttpMethod -eq "GET") {
      $auth = Get-AuthenticatedSession $req
      if ($null -eq $auth) {
        Send-JsonResponse $res 401 @{ ok=$false; error="Autenticação obrigatória." }
        continue
      }
      $cfg = Load-AiConfig
      Send-JsonResponse $res 200 @{
        ok      = $true
        enabled = ([bool]$cfg.enabled -and [bool]$cfg.apiKey)
        model   = [string]$cfg.model
        hasKey  = [bool]($cfg.apiKey.Length -gt 0)
      }
      continue
    }

    if ($path -eq "/api/ai/config" -and $req.HttpMethod -eq "POST") {
      $auth = Get-AuthenticatedSession $req
      if ($null -eq $auth -or -not (Test-IsMaster $auth.user) -or [bool]$auth.user.mustChangePassword) {
        Send-JsonResponse $res 403 @{ ok=$false; error="Apenas Administrador Master pode configurar a Gemini API no servidor." }
        continue
      }
      try {
        $body = Read-JsonRequest $req
        $cfg = Load-AiConfig
        $allowedModels = @("gemini-4-hydrogen", "gemini-4-argon", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite")
        $reqModel = if ($body.model) { ([string]$body.model).Trim() } else { [string]$cfg.model }
        if ($reqModel -notin $allowedModels) { $reqModel = "gemini-4-hydrogen" }

        if ([bool]$body.clearKey) {
          $cfg.apiKey = ""
          $cfg.enabled = $false
        } else {
          if ($null -ne $body.apiKey -and ([string]$body.apiKey).Trim().Length -gt 0) {
            $cfg.apiKey = ([string]$body.apiKey).Trim()
          }
          $cfg.model = $reqModel
          $cfg.enabled = ([bool]$body.enabled -and $cfg.apiKey.Length -gt 0)
        }
        Save-AiConfig $cfg
        $st = Load-CloudState
        if ($null -ne $st.snapshot) {
          Append-ServerAuditLog $st ([string]$auth.user.name) ([string]$auth.user.role) "CONFIG_GEMINI_AI" "Atualizou configuração Gemini no servidor (ativo=$($cfg.enabled), modelo=$($cfg.model))."
          Save-CloudState $st
        }
        Send-JsonResponse $res 200 @{
          ok      = $true
          enabled = [bool]$cfg.enabled
          model   = [string]$cfg.model
          hasKey  = [bool]($cfg.apiKey.Length -gt 0)
        }
      } catch {
        Send-JsonResponse $res 400 @{ ok=$false; error="Erro ao salvar configuração Gemini no servidor." }
      }
      continue
    }

    if ($path -eq "/api/ai/chat" -and $req.HttpMethod -eq "POST") {
      $auth = Get-AuthenticatedSession $req
      if ($null -eq $auth -or [bool]$auth.user.mustChangePassword) {
        Send-JsonResponse $res 401 @{ ok=$false; error="Sessão autenticada obrigatória." }
        continue
      }
      try {
        $body = Read-JsonRequest $req
        $cfg = Load-AiConfig
        $useKey = if ($body.testApiKey -and (Test-IsMaster $auth.user)) { ([string]$body.testApiKey).Trim() } else { [string]$cfg.apiKey }
        if (-not $useKey) {
          Send-JsonResponse $res 400 @{ ok=$false; error="Nenhuma chave Gemini API configurada no servidor." }
          continue
        }
        $useModel = if ($body.model) { ([string]$body.model).Trim() } else { [string]$cfg.model }
        if (-not $useModel) { $useModel = "gemini-4-hydrogen" }
        $promptInput = ([string]$body.input).Trim()
        if (-not $promptInput) {
          Send-JsonResponse $res 400 @{ ok=$false; error="Pergunta vazia." }
          continue
        }
        $sysInstr = if ($body.systemInstruction) { [string]$body.systemInstruction } else { "Você é a Poli, assistente oficial do Sistema JIP 2027 (Colégio Poliedro). Responda sempre em português do Brasil de acordo com o Regulamento Oficial do JIP 2027." }

        $tryModels = @($useModel)
        foreach ($fb in @("gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-4-hydrogen")) {
          if ($tryModels -notcontains $fb) { $tryModels += $fb }
        }

        $replyText = ""
        $usedModel = $useModel
        $lastErr = ""
        foreach ($candModel in $tryModels) {
          $payloadObj = [PSCustomObject]@{
            model              = $candModel
            system_instruction = $sysInstr
            store              = $false
            input              = $promptInput
          }
          $payloadBytes = [System.Text.Encoding]::UTF8.GetBytes(($payloadObj | ConvertTo-Json -Depth 6 -Compress))
          try {
            $wc = New-Object System.Net.WebClient
            $wc.Headers.Add("Content-Type", "application/json; charset=utf-8")
            $wc.Headers.Add("x-goog-api-key", $useKey)
            $respBytes = $wc.UploadData("https://generativelanguage.googleapis.com/v1/interactions", "POST", $payloadBytes)
            $wc.Dispose()
            $respText = [System.Text.Encoding]::UTF8.GetString($respBytes)
            $gResp = $respText | ConvertFrom-Json
            $replyText = Extract-GeminiInteractionText $gResp
            if ($replyText) {
              $usedModel = $candModel
              break
            }
          } catch {
            $webEx = if ($_.Exception.InnerException) { $_.Exception.InnerException } else { $_.Exception }
            $lastErr = $webEx.Message
            $statusCode = 0
            if ($webEx.Response) {
              try { $statusCode = [int]$webEx.Response.StatusCode } catch {}
            }
            if ($statusCode -eq 503 -or $statusCode -eq 429 -or $lastErr -match '503|429') { continue }
            break
          }
        }

        if (-not $replyText) {
          Send-JsonResponse $res 502 @{ ok=$false; error="Falha ao consultar Gemini API: $lastErr" }
          continue
        }
        Send-JsonResponse $res 200 @{ ok=$true; text=$replyText; model=$usedModel }
      } catch {
        $msg = $_.Exception.Message
        Send-JsonResponse $res 502 @{ ok=$false; error="Falha ao consultar Gemini API: $msg" }
      }
      continue
    }

    # 10. Arquivos Estáticos Protegidos (resolução canônica antes de validar /data/, scripts e dotfiles)
    if ($path -eq "/") { $path = "/index.html" }
    $decodedPath = [System.Uri]::UnescapeDataString($path)
    $rel = $decodedPath.TrimStart("/").Replace("/", "\")
    $fullPath = [System.IO.Path]::GetFullPath((Join-Path $Root $rel))

    if (-not $fullPath.StartsWith($RootWithSep, [System.StringComparison]::OrdinalIgnoreCase)) {
      $res.StatusCode = 403
      $buf = [System.Text.Encoding]::UTF8.GetBytes("403 - Acesso negado")
      $res.ContentType = "text/plain; charset=utf-8"
      $res.OutputStream.Write($buf, 0, $buf.Length)
      $res.Close()
      continue
    }

    $canonRel = "/" + $fullPath.Substring($RootWithSep.Length).Replace("\", "/").ToLower()
    if ($canonRel.StartsWith("/data/") -or $canonRel -eq "/data" -or
        $canonRel -match '(^|/)\.' -or
        $canonRel -match '\.(ps1|bat|cmd|log|env|bak)$' -or
        $canonRel -eq "/server.js" -or $canonRel -eq "/package.json" -or $canonRel -eq "/package-lock.json") {
      $res.StatusCode = 403
      $buf = [System.Text.Encoding]::UTF8.GetBytes("403 - Acesso negado")
      $res.ContentType = "text/plain; charset=utf-8"
      $res.OutputStream.Write($buf, 0, $buf.Length)
      $res.Close()
      continue
    }

    if (-not (Test-Path $fullPath -PathType Leaf)) {
      $res.StatusCode = 404
      $buf = [System.Text.Encoding]::UTF8.GetBytes("404 - Arquivo não encontrado")
      $res.ContentType = "text/plain; charset=utf-8"
      $res.OutputStream.Write($buf, 0, $buf.Length)
      $res.Close()
      continue
    }

    $ext = [System.IO.Path]::GetExtension($fullPath).ToLower()
    $res.ContentType = if ($MimeMap.ContainsKey($ext)) { $MimeMap[$ext] } else { "application/octet-stream" }
    $bytes = [System.IO.File]::ReadAllBytes($fullPath)
    $res.ContentLength64 = $bytes.Length
    $res.OutputStream.Write($bytes, 0, $bytes.Length)
    $res.Close()
  }
} finally {
  $listener.Stop()
  $listener.Close()
}
