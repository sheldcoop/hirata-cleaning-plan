# Connects the Hirata Cleaning Plan SharePoint lists to the Power Apps code app (run in the react-app folder).
#
#   cd react-app
#   ..\sharepoint\connect-lists.ps1 -Site https://ats.sharepoint.com/sites/<site>               # lists mode
#   ..\sharepoint\connect-lists.ps1 -Site https://ats.sharepoint.com/sites/<site> -Mode json    # only HCP_Document
#
# Needs: pac CLI signed in to the right environment (pac auth list), and `pac code init` done once.
param(
  [Parameter(Mandatory = $true)] [string]$Site,
  [ValidateSet("lists", "json")] [string]$Mode = "lists",
  [string]$Prefix = "HCP_"
)
$ErrorActionPreference = "Stop"
$names = if ($Mode -eq "json") { @("Document") } else { @("Users", "Tools", "Tasks", "Exceptions", "Magazines", "MagEvents", "History", "Meta") }
$lists = $names | ForEach-Object { "$Prefix$_" }
if (-not (Test-Path "power.config.json")) { throw "Run this in the react-app folder (power.config.json not found)." }

$failed = @()
foreach ($list in $lists) {
  Write-Host "Connecting $list ..." -ForegroundColor Cyan
  pac code add-data-source -a sharepointonline -t $list -d $Site
  if ($LASTEXITCODE -ne 0) { $failed += $list }
}
Write-Host ""
if ($failed.Count) {
  Write-Host "Not connected: $($failed -join ', ')" -ForegroundColor Red
  Write-Host "Check the list exists on the site and you can open it, then run this script again."
  exit 1
}
Write-Host "All $($lists.Count) list(s) connected. Next: npm run build, then pac code push." -ForegroundColor Green
