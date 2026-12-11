# Render a captured plain-text log as a PNG image.
#
# The image is produced from the real log file only; no text is typed by hand.
# It exists so that the delivery also carries a picture of the failing output
# for reviewers that cannot read the raw log from a terminal.
param(
  [Parameter(Mandatory = $true)][string]$LogPath,
  [Parameter(Mandatory = $true)][string]$OutPath,
  [Parameter(Mandatory = $true)][string]$Title,
  [string]$Subtitle = '',
  [int]$Width = 1500,
  [int]$MaxLines = 48
)

Add-Type -AssemblyName System.Drawing

$lines = @(Get-Content -LiteralPath $LogPath | ForEach-Object { $_.TrimEnd() })
if ($lines.Count -gt $MaxLines) {
  $lines = $lines[0..($MaxLines - 2)] + @('', '... output truncated, full log: ' + (Split-Path -Leaf $LogPath))
}

$bodyFont = New-Object System.Drawing.Font('Consolas', 12)
$titleFont = New-Object System.Drawing.Font('Consolas', 17, [System.Drawing.FontStyle]::Bold)
$subFont = New-Object System.Drawing.Font('Consolas', 11)
$lineHeight = 19
$padding = 24
$headerHeight = 96
$height = $headerHeight + ($lines.Count * $lineHeight) + 40
$bmp = New-Object System.Drawing.Bitmap($Width, $height)
$graphics = [System.Drawing.Graphics]::FromImage($bmp)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit
$graphics.Clear([System.Drawing.Color]::FromArgb(18, 18, 22))
$headerBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(196, 48, 48))
$graphics.FillRectangle($headerBrush, 0, 0, $Width, $headerHeight)
$white = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(240, 240, 240))
$green = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(126, 217, 87))
$grey = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(160, 160, 160))
$graphics.DrawString($Title, $titleFont, $white, $padding, 16)
if ($Subtitle -ne '') { $graphics.DrawString($Subtitle, $subFont, $green, $padding, 55) }
$y = $headerHeight + 14
foreach ($line in $lines) {
  $text = $line
  if ($text.Length -gt 170) { $text = $text.Substring(0, 167) + '...' }
  $graphics.DrawString($text, $bodyFont, $white, $padding, $y)
  $y += $lineHeight
}
$graphics.DrawString(('source: ' + (Split-Path -Leaf $LogPath)), $subFont, $grey, $padding, ($height - 26))
$graphics.Dispose()
$bmp.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()
Write-Output ('PNG=' + $OutPath)
Write-Output ('BYTES=' + (Get-Item $OutPath).Length)

