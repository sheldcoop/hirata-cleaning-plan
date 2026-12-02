# Connects the Hirata Cleaning Plan SharePoint lists to the Power Apps code app (run in the react-app folder).
#
#   cd react-app
#   ..\sharepoint\connect-lists.ps1 -Site https://ats.sharepoint.com/sites/<site>               # lists mode
#   ..\sharepoint\connect-lists.ps1 -Site https://ats.sharepoint.com/sites/<site> -Mode json    # only HCP_Document
#
# Works with either Power Apps CLI (they write the same power.config.json and .power folder):
#   pac (default):  needs `pac auth create` and `pac code init` done once
#   pa:             add -Tool pa; needs `npx pa auth login` and `npx pa app init` done once
#                   (pa comes with the app: npm install puts it in node_modules)
param(
  [Parameter(Mandatory = $true)] [string]$Site,
  [ValidateSet("lists", "json")] [string]$Mode = "lists",
  [ValidateSet("pac", "pa")] [string]$Tool = "pac",
  [string]$Prefix = "HCP_"
)
$ErrorActionPreference = "Stop"
$names = if ($Mode -eq "json") { @("Document") } else { @("Users", "Tools", "Tasks", "Exceptions", "Magazines", "MagEvents", "History", "Meta") }
$lists = $names | ForEach-Object { "$Prefix$_" }
if (-not (Test-Path "power.config.json")) { throw "Run this in the react-app folder (power.config.json not found)." }

$failed = @()
foreach ($list in $lists) {
  Write-Host "Connecting $list ..." -ForegroundColor Cyan
  if ($Tool -eq "pa") {
    npx pa app add data-source --connector shared_sharepointonline --dataset $Site --table $list --as table
  } else {
    pac code add-data-source -a sharepointonline -t $list -d $Site
  }
  if ($LASTEXITCODE -ne 0) { $failed += $list }
}
Write-Host ""
if ($failed.Count) {
  Write-Host "Not connected: $($failed -join ', ')" -ForegroundColor Red
  Write-Host "Check the list exists on the site and you can open it, then run this script again."
  exit 1
}
Write-Host "All $($lists.Count) list(s) connected. Next: npm run build, then pac code push (or: npx pa app push)." -ForegroundColor Green
