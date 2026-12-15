# Recalculate workbooks in a hidden, private Excel instance and report formula errors.
# Usage: powershell -File recalc_excel.ps1 file1.xlsx file2.xlsx
param([Parameter(ValueFromRemainingArguments = $true)][string[]]$Files)
$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
$excel.DisplayAlerts = $false
$bad = 0
try {
    foreach ($f in $Files) {
        $wb = $excel.Workbooks.Open((Resolve-Path $f).Path)
        $excel.CalculateFull()
        $n = 0; $e = 0
        foreach ($ws in $wb.Worksheets) {
            $cells = $null
            try { $cells = $ws.UsedRange.SpecialCells(-4123) } catch { }
            if ($cells) { $n += $cells.Count }
            $errs = $null
            try { $errs = $ws.UsedRange.SpecialCells(-4123, 16) } catch { }
            if ($errs) { $e += $errs.Count; Write-Output "  ERROR in $($ws.Name) $($errs.Address())" }
        }
        $wb.Save(); $wb.Close($false)
        $bad += $e
        Write-Output "$(Split-Path $f -Leaf): $n formulas, $e errors"
    }
} finally {
    $excel.Quit()
    [void][Runtime.InteropServices.Marshal]::ReleaseComObject($excel)
}
exit $bad
